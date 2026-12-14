// How a lock is classified and explained. The agent wording is blunt on purpose: models retry
// anything that reads as transient, and each retry is another failed login on the server.

import type { SiteSummary } from '../../shared/site-types'
import type { SiteEnvironmentLock } from '../../shared/site-environment-lock-types'
import { isAuthError } from '../ssh/ssh-connection-utils'

export type SshConnectFailureKind = 'auth' | 'unreachable' | 'other'

// ENETUNREACH and DNS failures are left out: they mean the user is offline or mistyped the host,
// not that the server is refusing this IP.
const UNREACHABLE_CODES = new Set(['ETIMEDOUT', 'ECONNREFUSED', 'ECONNRESET', 'EHOSTUNREACH'])
const UNREACHABLE_MESSAGE =
  /ETIMEDOUT|ECONNREFUSED|ECONNRESET|EHOSTUNREACH|timed out while waiting for handshake|connection timed out|connection refused|connection reset/i
const AUTH_MESSAGE =
  /permission denied|authentication failed|all configured authentication methods/i

export function classifySshConnectFailure(error: unknown): SshConnectFailureKind {
  if (!(error instanceof Error)) {
    return 'other'
  }
  if (isAuthError(error) || AUTH_MESSAGE.test(error.message)) {
    return 'auth'
  }
  const code = (error as NodeJS.ErrnoException).code
  if ((code && UNREACHABLE_CODES.has(code)) || UNREACHABLE_MESSAGE.test(error.message)) {
    return 'unreachable'
  }
  return 'other'
}

export function describeEnvironmentLock(lock: SiteEnvironmentLock): string {
  const cause =
    lock.reason === 'auth-rejected'
      ? 'the server rejected the stored SSH login'
      : 'the server could not be reached, so this IP may already be blocked'
  return `SSH for '${lock.environment}' (${lock.target}) is locked: ${cause}. Do not retry this or any other SSH route (raw ssh, sshpass, scp, rsync, another Muster tool); repeated failures get the user's IP blocked by the server firewall. Stop and ask the user to update the SSH details or unlock the environment in Muster > Sites. There is no tool to unlock it.`
}

/** Lock fields for a plan refusal, or {} when the environment is not locked. */
export function summaryLockRefusal(
  summary: SiteSummary,
  environment: string | null
): Record<string, unknown> {
  const lock = environment ? summary.locks?.[environment] : undefined
  if (!lock) {
    return {}
  }
  const { blocked_by: _ignored, ...fields } = environmentLockToolFields(lock)
  return fields
}

/** The fields every agent-facing refusal carries, so a model can branch on `locked`. */
export function environmentLockToolFields(lock: SiteEnvironmentLock): Record<string, unknown> {
  return {
    ok: false,
    blocked: true,
    locked: true,
    blocked_by: ['environment-locked'],
    environment: lock.environment,
    target: lock.target,
    lock_reason: lock.reason,
    locked_at: new Date(lock.lockedAt).toISOString(),
    message: describeEnvironmentLock(lock)
  }
}
