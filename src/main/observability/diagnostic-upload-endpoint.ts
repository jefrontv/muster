// Diagnostic upload routing. Kept outside ipc/diagnostics.ts so crash
// reporting can attach logs through the same endpoint rules.

/** Deployed alongside the download page; env overrides let a dev build aim at a local PHP server. */
export const DEFAULT_DIAGNOSTICS_TOKEN_URL = 'https://muster.tools.efront.dev/diagnostics/token'

export function resolveDiagnosticBuildTokenEndpoint(): string | null {
  const endpoint =
    typeof ORCA_DIAGNOSTICS_TOKEN_URL !== 'undefined'
      ? ORCA_DIAGNOSTICS_TOKEN_URL
      : ((globalThis as { ORCA_DIAGNOSTICS_TOKEN_URL?: string | null })
          .ORCA_DIAGNOSTICS_TOKEN_URL ?? null)
  return typeof endpoint === 'string' && endpoint.length > 0 ? endpoint : null
}

export function resolveDiagnosticBuildIdentity(): 'stable' | 'rc' | null {
  const ident =
    typeof ORCA_BUILD_IDENTITY !== 'undefined'
      ? ORCA_BUILD_IDENTITY
      : ((globalThis as { ORCA_BUILD_IDENTITY?: 'stable' | 'rc' | null }).ORCA_BUILD_IDENTITY ??
        null)
  return ident === 'stable' || ident === 'rc' ? ident : null
}

export function resolveDiagnosticTokenEndpoint(): string | null {
  for (const name of ['MUSTER_DIAGNOSTICS_TOKEN_URL', 'ORCA_DIAGNOSTICS_TOKEN_URL'] as const) {
    const fromEnv = process.env[name]?.trim()
    if (fromEnv) {
      return fromEnv
    }
  }
  return resolveDiagnosticBuildTokenEndpoint() ?? DEFAULT_DIAGNOSTICS_TOKEN_URL
}

export function resolveDiagnosticOrcaChannel(): 'stable' | 'rc' | 'dev' {
  const ident = resolveDiagnosticBuildIdentity()
  if (ident === 'stable' || ident === 'rc') {
    return ident
  }
  return 'dev'
}
