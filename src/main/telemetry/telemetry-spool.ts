// Hand-off for events raised in the --site-mcp process, which never starts the telemetry client.
// It appends to a spool beside the GUI's profile; the GUI drains it through track(), so consent,
// validation and the burst caps all apply at drain time.

import { appendFileSync, readFileSync, renameSync, statSync, unlinkSync } from 'node:fs'
import type { EventName } from '../../shared/telemetry-events'

export const TELEMETRY_SPOOL_FILE = 'telemetry-spool.ndjson'
// A wedged GUI must not let the spool grow without bound.
const MAX_SPOOL_BYTES = 256 * 1024
const SPOOLABLE = new Set<string>(['site_run_finished', 'site_ssh_connect_failed'])

export function appendSpooledEvent(filePath: string, name: string, props: unknown): void {
  if (!SPOOLABLE.has(name)) {
    return
  }
  try {
    try {
      if (statSync(filePath).size > MAX_SPOOL_BYTES) {
        return
      }
    } catch {
      // No spool yet.
    }
    appendFileSync(filePath, `${JSON.stringify({ name, props })}\n`, { mode: 0o600 })
  } catch {
    // Telemetry must never fail the MCP server.
  }
}

type SpoolTrack = (name: EventName, props: Record<string, unknown>) => void

/** Moves the spool aside first, so lines appended while it is read land in a fresh file. */
export function drainSpool(filePath: string, track: SpoolTrack): number {
  const draining = `${filePath}.${process.pid}.draining`
  try {
    renameSync(filePath, draining)
  } catch {
    return 0
  }
  let drained = 0
  try {
    for (const line of readFileSync(draining, 'utf8').split('\n')) {
      if (!line.trim()) {
        continue
      }
      try {
        const parsed = JSON.parse(line) as { name?: unknown; props?: unknown }
        if (
          typeof parsed.name === 'string' &&
          SPOOLABLE.has(parsed.name) &&
          typeof parsed.props === 'object' &&
          parsed.props !== null
        ) {
          track(parsed.name as EventName, parsed.props as Record<string, unknown>)
          drained += 1
        }
      } catch {
        // A torn last line from a crashed writer; skip it.
      }
    }
  } finally {
    try {
      unlinkSync(draining)
    } catch {
      // Already gone.
    }
  }
  return drained
}
