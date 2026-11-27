// Per-agent managed-hook installer with fail-open semantics and telemetry
// attribution. Lifted out of `src/main/index.ts` so the loop is unit-testable
// without standing up the full Electron startup graph — the catch site needs
// the agent label to fire `agent_hook_install_failed`, and the previous
// closure-style loop lost it.

import type { HookInstallAgent, HookInstallErrorClass } from '../../shared/telemetry-events'
import { track } from '../telemetry/client'

export type ManagedHookInstaller = readonly [HookInstallAgent, () => void]

// Why an enum: raw install errors carry config-file paths, which must never reach telemetry.
export function classifyHookInstallError(error: unknown): HookInstallErrorClass {
  if (error instanceof SyntaxError) {
    return 'invalid_config'
  }
  const code =
    error !== null && typeof error === 'object' && 'code' in error
      ? String((error as { code: unknown }).code)
      : ''
  if (code === 'EACCES' || code === 'EPERM') {
    return 'permission_denied'
  }
  if (code === 'ENOENT' || code === 'ENOTDIR') {
    return 'not_found'
  }
  if (code === 'EROFS') {
    return 'read_only'
  }
  if (code === 'EBUSY' || code === 'ETXTBSY') {
    return 'busy'
  }
  return 'other'
}

export function runManagedHookInstallers(installers: readonly ManagedHookInstaller[]): void {
  for (const [agent, install] of installers) {
    try {
      install()
    } catch (error) {
      console.error(`[agent-hooks] Failed to install ${agent} managed hooks:`, error)
      // Why: telemetry must not break fail-open. A throw inside `track` (e.g.
      // a corrupted settings store the resolveConsent path reads from) would
      // otherwise abort the for-loop and skip later agents' installers.
      try {
        track('agent_hook_install_failed', { agent, error_class: classifyHookInstallError(error) })
      } catch (telemetryError) {
        console.error('[agent-hooks] Failed to record install-failure telemetry:', telemetryError)
      }
    }
  }
}
