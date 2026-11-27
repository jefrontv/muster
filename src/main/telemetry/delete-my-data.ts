import { net } from 'electron'
import type { TelemetryDeletionResult } from '../../shared/telemetry-privacy-types'
import { resolveTelemetryDeleteUrl, telemetryKeyHeaders } from './telemetry-endpoint'

type DeletionFetch = (
  url: string,
  init: { method: 'POST'; headers: Record<string, string>; body: string; signal: AbortSignal }
) => Promise<{ status: number }>

const REQUEST_TIMEOUT_MS = 15_000

/** Asks the server to delete every event stored under this install ID. */
export async function requestTelemetryDeletion(
  installId: string,
  fetchImpl: DeletionFetch = (url, init) => net.fetch(url, init)
): Promise<TelemetryDeletionResult> {
  try {
    const response = await fetchImpl(resolveTelemetryDeleteUrl(), {
      method: 'POST',
      headers: { ...telemetryKeyHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ install_id: installId }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    })
    if (response.status >= 200 && response.status < 300) {
      return { ok: true }
    }
    // Why: only the status crosses IPC; response bodies may carry infrastructure detail.
    return { ok: false, error: `HTTP ${response.status}` }
  } catch {
    return { ok: false, error: 'network request failed' }
  }
}
