import type { SiteEnvironmentLock } from '../../../../shared/site-environment-lock-types'
import { translate } from '@/i18n/i18n'

export function siteLockTitle(lock: SiteEnvironmentLock): string {
  return lock.reason === 'auth-rejected'
    ? translate(
        'auto.components.sites.SiteEnvironmentLock.authTitle',
        'SSH locked: the server rejected the login'
      )
    : translate(
        'auto.components.sites.SiteEnvironmentLock.unreachableTitle',
        'SSH locked: the server stopped answering'
      )
}

export function siteLockExplanation(lock: SiteEnvironmentLock): string {
  return lock.reason === 'auth-rejected'
    ? translate(
        'auto.components.sites.SiteEnvironmentLock.authExplanation',
        "Muster stopped further attempts so the server doesn't block your IP. Saving a new password, user, host, port or key option unlocks it."
      )
    : translate(
        'auto.components.sites.SiteEnvironmentLock.unreachableExplanation',
        'The connection failed, so your IP may already be blocked. Unlock it once the server is reachable again.'
      )
}

/** 'agent:run_ssh_command' → 'an agent (run_ssh_command)'. */
export function siteLockSourceLabel(source: string): string {
  if (source === 'agent' || source.startsWith('agent:')) {
    const tool = source.slice('agent:'.length)
    return tool
      ? translate(
          'auto.components.sites.SiteEnvironmentLock.sourceAgentTool',
          'an agent ({{tool}})',
          {
            tool
          }
        )
      : translate('auto.components.sites.SiteEnvironmentLock.sourceAgent', 'an agent')
  }
  switch (source) {
    case 'deploy':
      return translate('auto.components.sites.SiteEnvironmentLock.sourceDeploy', 'a deploy')
    case 'import':
      return translate('auto.components.sites.SiteEnvironmentLock.sourceImport', 'an import')
    case 'test-connection':
      return translate('auto.components.sites.SiteEnvironmentLock.sourceTest', 'a connection test')
    default:
      return source
  }
}

export function siteLockTime(lockedAt: number, now = Date.now()): string {
  const minutes = Math.round((now - lockedAt) / 60_000)
  if (minutes < 1) {
    return translate('auto.components.sites.SiteEnvironmentLock.justNow', 'just now')
  }
  const format = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' })
  if (minutes < 60) {
    return format.format(-minutes, 'minute')
  }
  const hours = Math.round(minutes / 60)
  return hours < 24 ? format.format(-hours, 'hour') : format.format(-Math.round(hours / 24), 'day')
}
