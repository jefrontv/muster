import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import type { ActiveCollabAuthBlock } from '../../../shared/activecollab-types'
import { ActiveCollabConnectDialog } from '@/components/activecollab-connect-dialog'
import { translate } from '@/i18n/i18n'
import { useAppStore } from '@/store'

const TOAST_ID = 'activecollab-auth-block'

function lockedUntilLabel(until: number): string {
  return new Date(until).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

// Why: main stops every ActiveCollab request once the token is rejected, so nothing recovers until
// the user signs in again. The toast stays up until they do.
export function ActiveCollabReconnectPrompt(): React.JSX.Element {
  const checkActiveCollabConnection = useAppStore((s) => s.checkActiveCollabConnection)
  const [block, setBlock] = useState<ActiveCollabAuthBlock | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)

  useEffect(() => {
    const api = window.api?.activecollab
    if (!api?.authBlock || !api.onAuthBlockChanged) {
      return
    }
    let live = true
    void api
      .authBlock()
      .then((next) => {
        if (live) {
          setBlock(next)
        }
      })
      .catch(() => undefined)
    const stop = api.onAuthBlockChanged(setBlock)
    return () => {
      live = false
      stop()
    }
  }, [])

  useEffect(() => {
    if (block === null || dialogOpen) {
      toast.dismiss(TOAST_ID)
      return
    }
    if (block.kind === 'rejected') {
      toast.warning(
        translate(
          'auto.components.activecollab.reconnect.prompt.title',
          'ActiveCollab signed you out'
        ),
        {
          id: TOAST_ID,
          description: translate(
            'auto.components.activecollab.reconnect.prompt.description',
            'Muster has stopped contacting ActiveCollab until you sign in again.'
          ),
          duration: Infinity,
          action: {
            label: translate(
              'auto.components.activecollab.reconnect.prompt.action',
              'Re-authenticate'
            ),
            onClick: () => setDialogOpen(true)
          }
        }
      )
      return
    }
    const remaining = block.until - Date.now()
    if (remaining <= 0) {
      toast.dismiss(TOAST_ID)
      return
    }
    toast.warning(
      translate(
        'auto.components.activecollab.reconnect.prompt.locked_title',
        'ActiveCollab is blocking this network'
      ),
      {
        id: TOAST_ID,
        description: translate(
          'auto.components.activecollab.reconnect.prompt.locked_description',
          'Too many failed sign-ins. Muster will try again at {{value0}}.',
          { value0: lockedUntilLabel(block.until) }
        ),
        duration: remaining
      }
    )
  }, [block, dialogOpen])

  return (
    <ActiveCollabConnectDialog
      open={dialogOpen}
      onOpenChange={setDialogOpen}
      onConnected={() => void checkActiveCollabConnection()}
      overlayClassName="z-[110]"
      contentClassName="z-[120]"
    />
  )
}
