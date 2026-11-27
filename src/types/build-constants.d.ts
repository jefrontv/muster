// Ambient declarations for compile-time constants substituted by the build
// configs (electron-vite's main `define` block). Contributor and `pnpm dev`
// builds substitute literal `null`; the release workflow provides real values
// from GitHub Actions secrets.

// Release channel; `null` reports as `dev` in telemetry and bundle headers.
declare const ORCA_BUILD_IDENTITY: 'stable' | 'rc' | null
// Usage-telemetry ingest key. `null` keeps the transport off unless
// MUSTER_TELEMETRY_KEY is set at runtime (src/main/telemetry/telemetry-endpoint.ts).
declare const MUSTER_TELEMETRY_KEY: string | null

// Diagnostic-bundle token endpoint override. `null` falls back to the
// muster.tools default; MUSTER_DIAGNOSTICS_TOKEN_URL at runtime wins over both.
declare const ORCA_DIAGNOSTICS_TOKEN_URL: string | null

// Bitbucket OAuth consumer for the desktop Connect flow. Substituted by CI
// from repo secrets; `null` in contributor builds, which then rely on the
// ORCA_BITBUCKET_OAUTH_CLIENT_ID/_SECRET env vars or `.env.local`
// (src/main/bitbucket/oauth-config.ts). Env always wins over the baked value.
declare const ORCA_BITBUCKET_OAUTH_CLIENT_ID_BAKED: string | null
declare const ORCA_BITBUCKET_OAUTH_CLIENT_SECRET_BAKED: string | null
