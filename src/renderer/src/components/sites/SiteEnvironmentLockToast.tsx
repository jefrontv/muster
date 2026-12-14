import { Lock } from 'lucide-react'
import type React from 'react'
import { useState } from 'react'
import { toast } from 'sonner'
import type { SiteEnvironmentLock } from '../../../../shared/site-environment-lock-types'
import { translate } from '@/i18n/i18n'
import { Button } from '@/components/ui/button'
import { siteLockSourceLabel, siteLockTitle } from './site-environment-lock-labels'

/** Dedicated lock toast: confirms an unlock in place instead of opening a dialog over the app. */
export function SiteEnvironmentLockToast({
  toastId,
  lock,
  siteName,
  onFix,
  onUnlock
}: {
  toastId: string | number
  lock: SiteEnvironmentLock
  siteName: string
  onFix: () => void
  onUnlock: () => Promise<void>
}): React.JSX.Element {
  const [confirming, setConfirming] = useState(false)
  return (
    <div
      role="alert"
      className="flex w-[var(--width)] gap-3 rounded-lg border border-status-danger-border bg-popover p-3 text-popover-foreground shadow-lg"
    >
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-status-danger-background text-status-danger">
        <Lock className="size-4" aria-hidden />
      </span>
      <div className="min-w-0 flex-1 space-y-2">
        <div>
          <p className="truncate text-xs text-muted-foreground">
            {translate(
              'auto.components.sites.SiteEnvironmentLockToast.eyebrow',
              '{{site}} · {{environment}}',
              {
                site: siteName,
                environment: lock.environment
              }
            )}
          </p>
          <p className="text-sm font-medium">{siteLockTitle(lock)}</p>
          <p className="text-xs text-muted-foreground">
            {confirming
              ? translate(
                  'auto.components.sites.SiteEnvironmentLockToast.confirmBody',
                  'Unlock without changing details? A wrong password fails again and locks it again.'
                )
              : translate(
                  'auto.components.sites.SiteEnvironmentLockToast.body',
                  '{{target}}, tried by {{source}}. Muster blocked further attempts so the server does not ban your IP.',
                  { target: lock.target, source: siteLockSourceLabel(lock.source) }
                )}
          </p>
        </div>
        <div className="flex justify-end gap-1">
          {confirming ? (
            <>
              <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
                {translate('auto.components.sites.SiteEnvironmentLockToast.cancel', 'Cancel')}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  toast.dismiss(toastId)
                  void onUnlock()
                }}
              >
                {translate('auto.components.sites.SiteEnvironmentLockToast.confirm', 'Unlock')}
              </Button>
            </>
          ) : (
            <>
              <Button variant="ghost" size="sm" onClick={() => toast.dismiss(toastId)}>
                {translate('auto.components.sites.SiteEnvironmentLockToast.dismiss', 'Dismiss')}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setConfirming(true)}>
                {translate('auto.components.sites.SiteEnvironmentLockToast.unlock', 'Unlock')}
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  toast.dismiss(toastId)
                  onFix()
                }}
              >
                {translate('auto.components.sites.SiteEnvironmentLockToast.fix', 'Fix details')}
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
