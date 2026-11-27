// Shared key sent to muster.tools ingest and diagnostics endpoints. It ships in the binary,
// so it filters drive-by traffic rather than authenticating; the server's rate limits bound abuse.
// Lives outside telemetry/ so the diagnostics lane can use it without importing telemetry.

export const MUSTER_TOOLS_KEY_HEADER = 'X-Muster-Telemetry-Key'

function buildKey(): string | null {
  const key =
    typeof MUSTER_TELEMETRY_KEY !== 'undefined'
      ? MUSTER_TELEMETRY_KEY
      : ((globalThis as { MUSTER_TELEMETRY_KEY?: string | null }).MUSTER_TELEMETRY_KEY ?? null)
  return typeof key === 'string' && key.length > 0 ? key : null
}

/** Release builds bake the key in; dev builds have none unless MUSTER_TELEMETRY_KEY is set at runtime. */
export function resolveMusterToolsKey(): string | null {
  const fromEnv = process.env.MUSTER_TELEMETRY_KEY?.trim()
  return fromEnv ? fromEnv : buildKey()
}

export function musterToolsKeyHeaders(): Record<string, string> {
  const key = resolveMusterToolsKey()
  return key ? { [MUSTER_TOOLS_KEY_HEADER]: key } : {}
}
