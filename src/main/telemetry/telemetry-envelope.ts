import type { CommonProps } from '../../shared/telemetry-events'
import type { QueuedEvent } from './event-queue'

export const TELEMETRY_ENVELOPE_SCHEMA_VERSION = 1

export type EnvelopeCommon = Omit<CommonProps, 'install_id' | 'session_id'>

/** Wire shape of one ingest POST; the server contract lives in the telemetry spec's CONTRACT section. */
export type TelemetryEnvelope = {
  readonly schema: typeof TELEMETRY_ENVELOPE_SCHEMA_VERSION
  readonly install_id: string
  readonly sent_at: string
  readonly common: EnvelopeCommon
  readonly events: readonly QueuedEvent[]
}

export function buildEnvelope(
  installId: string,
  common: EnvelopeCommon,
  events: readonly QueuedEvent[],
  now: Date
): TelemetryEnvelope {
  return {
    schema: TELEMETRY_ENVELOPE_SCHEMA_VERSION,
    install_id: installId,
    sent_at: now.toISOString(),
    common,
    events
  }
}

export function envelopeCommonFrom(props: CommonProps): EnvelopeCommon {
  const { install_id: _installId, session_id: _sessionId, ...common } = props
  return common
}
