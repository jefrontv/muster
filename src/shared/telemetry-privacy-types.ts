// IPC shapes for the Privacy pane's usage-data controls.
import type { CommonProps } from './telemetry-events'

export type SentEventRecord = {
  readonly sent_at: string
  readonly install_id: string
  readonly common: Omit<CommonProps, 'install_id' | 'session_id'>
  readonly name: string
  readonly ts: string
  readonly props: Record<string, unknown>
}

export type TelemetryDeletionResult = { ok: true } | { ok: false; error: string }

export type TelemetryExportResult = { ok: true; saved: boolean } | { ok: false; error: string }
