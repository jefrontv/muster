import { z } from 'zod'
import { commonPropsSchema, eventSchemas } from './telemetry-events'

export const TELEMETRY_ALLOWLIST_SCHEMA_VERSION = 1

export type TelemetryAllowlist = {
  schema: number
  common: Record<string, unknown>
  events: Record<string, Record<string, unknown>>
}

/** The ingest server validates incoming events against this, so it must track the zod schemas exactly. */
export function buildTelemetryAllowlist(): TelemetryAllowlist {
  const events: Record<string, Record<string, unknown>> = {}
  for (const name of Object.keys(eventSchemas).sort()) {
    events[name] = z.toJSONSchema(eventSchemas[name as keyof typeof eventSchemas], {
      target: 'draft-2020-12',
      unrepresentable: 'throw'
    }) as Record<string, unknown>
  }
  return {
    schema: TELEMETRY_ALLOWLIST_SCHEMA_VERSION,
    // The envelope carries install_id at top level and session_id per event, not in common.
    common: z.toJSONSchema(commonPropsSchema.omit({ install_id: true, session_id: true }), {
      target: 'draft-2020-12'
    }) as Record<string, unknown>,
    events
  }
}
