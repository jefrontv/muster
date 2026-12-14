export type SiteEnvironmentResolutionReason =
  | 'branch-match'
  | 'active-environment'
  | 'default-main'
  | 'first-environment'
  | 'no-environments'

export type SiteEnvironmentResolution = {
  environment: string | null
  reason: SiteEnvironmentResolutionReason
  /** True when the branch matched nothing — a write action must be blocked or confirmed. */
  requiresConfirmation: boolean
}
