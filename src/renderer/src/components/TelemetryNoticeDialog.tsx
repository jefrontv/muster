// One-time usage-data notice. Sharing is on by default and pre-checked, but
// main sends nothing until this is answered; closing keeps the switch as shown.

import { useEffect, useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import { useMountedRef } from '@/hooks/useMountedRef'
import { translate } from '@/i18n/i18n'
import { Button } from './ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from './ui/dialog'
import { Label } from './ui/label'
import { Switch } from './ui/switch'
import { answerNotice, getConsentState } from '../lib/telemetry'
import { useAppStore } from '../store'

const SWITCH_ID = 'telemetry-notice-share'

export function TelemetryNoticeDialog(): React.JSX.Element | null {
  const telemetry = useAppStore((s) => s.settings?.telemetry)
  // Main's telemetry handlers don't broadcast settings:changed, so refetch after answering.
  const fetchSettings = useAppStore((s) => s.fetchSettings)
  const [pending, setPending] = useState(false)
  const [share, setShare] = useState(true)
  const [inFlight, setInFlight] = useState(false)
  const mountedRef = useMountedRef()

  useEffect(() => {
    let stale = false
    // Why ask main: env kill switches (DO_NOT_TRACK, CI) are main-side state, and they skip the notice.
    void getConsentState().then((state) => {
      if (!stale) {
        setPending(state.effective === 'pending_banner')
      }
    })
    return () => {
      stale = true
    }
  }, [telemetry?.optedIn, telemetry?.noticeVersion])

  if (!pending || !telemetry) {
    return null
  }

  const answer = async (): Promise<void> => {
    if (inFlight) {
      return
    }
    setInFlight(true)
    try {
      await answerNotice(share)
      await fetchSettings()
      if (mountedRef.current) {
        setPending(false)
      }
    } finally {
      if (mountedRef.current) {
        setInFlight(false)
      }
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          void answer()
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {translate('auto.components.TelemetryNoticeDialog.51efc49071', 'Help improve Muster')}
          </DialogTitle>
          <DialogDescription>
            {translate(
              'auto.components.TelemetryNoticeDialog.30c99d7c83',
              'Muster can send efront anonymous usage data: which features you use, your app version and operating system, and error counts. It never sends file contents, paths, project, site or page names, prompts, chat or terminal output.'
            )}
          </DialogDescription>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          {translate(
            'auto.components.TelemetryNoticeDialog.3b76393e2d',
            'Diagnostics are separate. You only send them yourself, after reviewing the file, and you get a support code to quote.'
          )}
        </p>
        <div className="flex items-center justify-between gap-4 py-1">
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-4" />
            <Label htmlFor={SWITCH_ID}>
              {translate(
                'auto.components.settings.PrivacyPane.fe904ac984',
                'Share anonymous usage data'
              )}
            </Label>
          </div>
          <Switch id={SWITCH_ID} checked={share} disabled={inFlight} onCheckedChange={setShare} />
        </div>
        <DialogFooter className="items-center sm:justify-between">
          <p className="text-xs text-muted-foreground">
            {translate(
              'auto.components.TelemetryNoticeDialog.e183cbc4e6',
              'You can change this anytime in Settings > Privacy.'
            )}
          </p>
          <Button onClick={() => void answer()} disabled={inFlight}>
            {translate('auto.components.TelemetryNoticeDialog.63ef955bf3', 'Continue')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
