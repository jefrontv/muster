// One dedicated toast per new SSH lock, wherever the user is in the app.
import { createElement, useEffect } from 'react'
import { toast } from 'sonner'
import type { SiteEnvironmentLock } from '../../../../shared/site-environment-lock-types'
import { translate } from '@/i18n/i18n'
import { useAppStore } from '@/store'
import { SiteEnvironmentLockToast } from './SiteEnvironmentLockToast'
import { requestSiteEnvironmentFocus } from './site-environment-focus-request'

export function siteEnvironmentLockToastId(lock: SiteEnvironmentLock): string {
  return `site-lock:${lock.siteId}:${lock.environment}:${lock.lockedAt}`
}

export function openLockedEnvironment(lock: SiteEnvironmentLock): void {
  const store = useAppStore.getState()
  store.openSitesPage()
  store.selectSite(lock.siteId)
  requestSiteEnvironmentFocus(lock.siteId, lock.environment)
}

export function announceSiteEnvironmentLock(lock: SiteEnvironmentLock): void {
  const siteName =
    useAppStore.getState().sites.find((entry) => entry.site.id === lock.siteId)?.site.displayName ??
    lock.siteId
  toast.custom(
    (id) =>
      createElement(SiteEnvironmentLockToast, {
        toastId: id,
        lock,
        siteName,
        onFix: () => openLockedEnvironment(lock),
        onUnlock: async () => {
          const error = await useAppStore
            .getState()
            .unlockSiteEnvironment(lock.siteId, lock.environment)
          if (error) {
            toast.error(error)
            return
          }
          toast.success(
            translate(
              'auto.components.sites.SiteEnvironmentLockToast.unlocked',
              '{{environment}} unlocked',
              {
                environment: lock.environment
              }
            )
          )
        }
      }),
    // Infinity: the user has to see this; an agent may be about to try again.
    { id: siteEnvironmentLockToastId(lock), duration: Number.POSITIVE_INFINITY }
  )
}

export function useSiteEnvironmentLockToast(): void {
  useEffect(() => window.api.sites?.onEnvironmentLocked?.(announceSiteEnvironmentLock), [])
}
