/** Why Muster stopped opening SSH to an environment. */
export type SiteEnvironmentLockReason = 'auth-rejected' | 'unreachable'

/** An environment Muster refuses to connect to until the user fixes its details or unlocks it. */
export type SiteEnvironmentLock = {
  siteId: string
  environment: string
  reason: SiteEnvironmentLockReason
  lockedAt: number
  /** user@host:port of the attempt that locked it. */
  target: string
  /** Redacted connection error. */
  detail: string
  /** What made the attempt: 'agent:run_ssh_command', 'deploy', 'test-connection', … */
  source: string
  /** Connection details at lock time; a different fingerprint means the user corrected them. */
  credentialFingerprint: string
}
