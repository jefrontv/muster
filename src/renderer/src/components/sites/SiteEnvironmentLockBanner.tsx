import { Lock, LockOpen } from 'lucide-react'
import type React from 'react'
import { useState } from 'react'
import type { SiteEnvironmentLock } from '../../../../shared/site-environment-lock-types'
import { translate } from '@/i18n/i18n'
import { useAppStore } from '@/store'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import {
  siteLockExplanation,
  siteLockSourceLabel,
  siteLockTime,
  siteLockTitle
} from './site-environment-lock-labels'

export function SiteEnvironmentLockBanner({
  lock,
  compact = false,
  onFix
}: {
  lock: SiteEnvironmentLock
  /** Narrow layout for the right sidebar: actions sit under the text. */
  compact?: boolean
  onFix?: () => void
}): React.JSX.Element {
  const unlock = useAppStore((state) => state.unlockSiteEnvironment)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  const confirmUnlock = async (): Promise<void> => {
    setBusy(true)
    await unlock(lock.siteId, lock.environment)
    setBusy(false)
    setConfirmOpen(false)
  }

  return (
    <div
      role="alert"
      className={cn(
        'flex rounded-md border border-status-danger-border bg-status-danger-background',
        compact ? 'flex-col gap-2 p-2.5' : 'gap-3 p-3'
      )}
    >
      <div className="flex min-w-0 flex-1 gap-2.5">
        <Lock className="mt-0.5 size-4 shrink-0 text-status-danger" aria-hidden />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-sm font-medium text-status-danger">{siteLockTitle(lock)}</p>
          <p className="text-xs text-muted-foreground">
            {translate(
              'auto.components.sites.SiteEnvironmentLockBanner.meta',
              '{{target}} · locked {{time}} by {{source}}',
              {
                target: lock.target,
                time: siteLockTime(lock.lockedAt),
                source: siteLockSourceLabel(lock.source)
              }
            )}
          </p>
          {lock.detail && !compact ? (
            <p className="truncate font-mono text-xs text-muted-foreground" title={lock.detail}>
              {lock.detail}
            </p>
          ) : null}
          <p className="text-xs">{siteLockExplanation(lock)}</p>
        </div>
      </div>
      <div className={cn('flex shrink-0 gap-1.5', compact ? 'justify-end' : 'self-start')}>
        {onFix ? (
          <Button size="sm" onClick={onFix}>
            {translate('auto.components.sites.SiteEnvironmentLockToast.fix', 'Fix details')}
          </Button>
        ) : null}
        <Popover open={confirmOpen} onOpenChange={setConfirmOpen}>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm" className="gap-1.5">
              <LockOpen className="size-3.5" />
              {translate('auto.components.sites.SiteEnvironmentLockBanner.unlock', 'Unlock anyway')}
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-72 space-y-3 p-3">
            <p className="text-sm font-medium">
              {translate(
                'auto.components.sites.SiteEnvironmentLockBanner.confirmTitle',
                'Unlock without changing details?'
              )}
            </p>
            <p className="text-xs text-muted-foreground">
              {translate(
                'auto.components.sites.SiteEnvironmentLockBanner.confirmBody',
                'If the details are still wrong, the next attempt fails and locks it again. Each failed login counts toward a server ban.'
              )}
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setConfirmOpen(false)}>
                {translate('auto.components.sites.SiteEnvironmentLockBanner.cancel', 'Cancel')}
              </Button>
              <Button size="sm" disabled={busy} onClick={() => void confirmUnlock()}>
                {translate('auto.components.sites.SiteEnvironmentLockBanner.confirm', 'Unlock')}
              </Button>
            </div>
          </PopoverContent>
        </Popover>
      </div>
    </div>
  )
}
