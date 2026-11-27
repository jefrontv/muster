// Usage-data controls: see exactly what was sent, export it, reset the install
// ID, or ask efront to delete this install's events.

import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Database } from 'lucide-react'
import type { SentEventRecord } from '../../../../shared/telemetry-privacy-types'
import { translate } from '@/i18n/i18n'
import { Button } from '../ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '../ui/dialog'
import { Label } from '../ui/label'
import { ScrollArea } from '../ui/scroll-area'

export function PrivacyUsageDataSection(): React.JSX.Element {
  const [installId, setInstallId] = useState<string | null>(null)
  const [sentEvents, setSentEvents] = useState<SentEventRecord[] | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let stale = false
    void window.api.telemetryPrivacy.getInstallId().then((id) => {
      if (!stale) {
        setInstallId(id)
      }
    })
    return () => {
      stale = true
    }
  }, [])

  const openSentEvents = async (): Promise<void> => {
    setSentEvents(await window.api.telemetryPrivacy.getSentEvents())
  }

  const exportSentEvents = async (): Promise<void> => {
    const result = await window.api.telemetryPrivacy.exportSentEvents()
    if (!result.ok) {
      toast.error(
        translate(
          'auto.components.settings.PrivacyUsageDataSection.c71988f28e',
          'Could not export usage data'
        )
      )
    } else if (result.saved) {
      toast.success(
        translate(
          'auto.components.settings.PrivacyUsageDataSection.06b65182e1',
          'Usage data exported'
        )
      )
    }
  }

  const resetId = async (): Promise<void> => {
    setBusy(true)
    try {
      setInstallId(await window.api.telemetryPrivacy.resetInstallId())
      toast.success(
        translate('auto.components.settings.PrivacyUsageDataSection.5e6f194494', 'Install ID reset')
      )
    } finally {
      setBusy(false)
    }
  }

  const showDeleteFailure = (reason: string): void => {
    toast.error(
      translate(
        'auto.components.settings.PrivacyUsageDataSection.4a91aca544',
        'Could not delete usage data: {{value0}}',
        { value0: reason }
      )
    )
  }

  const deleteMyData = async (): Promise<void> => {
    setBusy(true)
    try {
      const result = await window.api.telemetryPrivacy.deleteMyData()
      if (result.ok) {
        setInstallId(await window.api.telemetryPrivacy.getInstallId())
        toast.success(
          translate(
            'auto.components.settings.PrivacyUsageDataSection.3b6f7bcd3c',
            'Your usage data was deleted'
          )
        )
      } else {
        showDeleteFailure(result.error)
      }
    } catch (error) {
      showDeleteFailure(error instanceof Error ? error.message : String(error))
    } finally {
      setBusy(false)
      setConfirmingDelete(false)
    }
  }

  return (
    <div className="space-y-2 py-2">
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          <Database className="mt-0.5 size-4 text-muted-foreground" />
          <div className="min-w-0 space-y-0.5">
            <Label className="text-sm">
              {translate(
                'auto.components.settings.PrivacyUsageDataSection.7ce1eba9f3',
                'Install ID'
              )}
            </Label>
            <p className="text-xs text-muted-foreground">
              {translate(
                'auto.components.settings.PrivacyUsageDataSection.5d587e17fa',
                "A random ID that groups this install's events. It is not linked to you, your account or this computer."
              )}
            </p>
            <p className="truncate font-mono text-xs text-muted-foreground">{installId ?? '-'}</p>
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={() => void resetId()} disabled={busy}>
          {translate('auto.components.settings.PrivacyUsageDataSection.a6685604d3', 'Reset ID')}
        </Button>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button variant="outline" size="sm" onClick={() => void openSentEvents()}>
          {translate(
            'auto.components.settings.PrivacyUsageDataSection.1dde58b440',
            "View what's sent"
          )}
        </Button>
        <Button variant="outline" size="sm" onClick={() => void exportSentEvents()}>
          {translate('auto.components.settings.PrivacyUsageDataSection.bec7c1a1da', 'Export')}
        </Button>
        <Button
          variant="destructive"
          size="sm"
          onClick={() => setConfirmingDelete(true)}
          disabled={busy}
        >
          {translate(
            'auto.components.settings.PrivacyUsageDataSection.6c79d1b9e1',
            'Delete my data'
          )}
        </Button>
      </div>

      <Dialog open={sentEvents !== null} onOpenChange={(open) => !open && setSentEvents(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {translate(
                'auto.components.settings.PrivacyUsageDataSection.448d47a7f4',
                'Recently sent usage data'
              )}
            </DialogTitle>
            <DialogDescription>
              {translate(
                'auto.components.settings.PrivacyUsageDataSection.8e9b3dafbd',
                'The last 200 events this install sent, exactly as they left Muster.'
              )}
            </DialogDescription>
          </DialogHeader>
          {sentEvents && sentEvents.length > 0 ? (
            <ScrollArea className="max-h-[50vh] rounded-xl bg-foreground/[0.05]">
              <pre className="whitespace-pre-wrap break-all p-3 font-mono text-xs">
                {JSON.stringify(sentEvents.toReversed(), null, 2)}
              </pre>
            </ScrollArea>
          ) : (
            <p className="text-sm text-muted-foreground">
              {translate(
                'auto.components.settings.PrivacyUsageDataSection.e218355d52',
                'Nothing has been sent yet.'
              )}
            </p>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={confirmingDelete} onOpenChange={setConfirmingDelete}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {translate(
                'auto.components.settings.PrivacyUsageDataSection.2314ac221a',
                'Delete usage data from efront'
              )}
            </DialogTitle>
            <DialogDescription>
              {translate(
                'auto.components.settings.PrivacyUsageDataSection.005da99b0c',
                'Asks the server to delete every event sent under this install ID, then gives this install a new ID.'
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setConfirmingDelete(false)} disabled={busy}>
              {translate('auto.components.settings.PrivacyUsageDataSection.c7be3a29bc', 'Cancel')}
            </Button>
            <Button variant="destructive" onClick={() => void deleteMyData()} disabled={busy}>
              {translate('auto.components.settings.PrivacyUsageDataSection.b931614659', 'Delete')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
