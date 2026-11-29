import { readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { durationBucket } from '../../shared/telemetry-measures'
import { track } from './client'

export const UNRESPONSIVE_MARKER_FILE = 'telemetry-unresponsive.json'
const MAX_REPORTS_PER_SESSION = 5
// Main keeps running while the renderer hangs, so it can note how long the hang has lasted.
const HEARTBEAT_MS = 30_000

type Marker = { startedAt: number; lastSeenAt: number }
type ResponsivenessSource = {
  on(event: 'unresponsive' | 'responsive' | 'closed', listener: () => void): unknown
}

let reportsThisSession = 0

function report(durationMs: number, recovered: boolean): void {
  if (reportsThisSession >= MAX_REPORTS_PER_SESSION) {
    return
  }
  reportsThisSession += 1
  track('window_unresponsive', { duration: durationBucket(durationMs), recovered })
}

function writeMarker(path: string | null, marker: Marker): void {
  try {
    if (path) {
      writeFileSync(path, JSON.stringify(marker))
    }
  } catch {
    // Without the marker an unrecovered hang just goes unreported.
  }
}

function removeMarker(path: string | null): void {
  try {
    if (path) {
      unlinkSync(path)
    }
  } catch {
    // Already gone.
  }
}

/** Reports a hang that was still going when the last session ended. Call once at startup. */
export function reportUnrecoveredUnresponsive(path: string | null): void {
  if (!path) {
    return
  }
  let marker: Partial<Marker> | null = null
  try {
    marker = JSON.parse(readFileSync(path, 'utf8')) as Partial<Marker>
  } catch {
    return
  }
  removeMarker(path)
  if (typeof marker?.startedAt === 'number' && typeof marker.lastSeenAt === 'number') {
    report(Math.max(0, marker.lastSeenAt - marker.startedAt), false)
  }
}

export function watchWindowResponsiveness(target: ResponsivenessSource, path: string | null): void {
  let since: number | null = null
  let heartbeat: ReturnType<typeof setInterval> | null = null
  const stopHeartbeat = (): void => {
    if (heartbeat) {
      clearInterval(heartbeat)
      heartbeat = null
    }
  }
  target.on('unresponsive', () => {
    if (since !== null) {
      return
    }
    const startedAt = Date.now()
    since = startedAt
    writeMarker(path, { startedAt, lastSeenAt: startedAt })
    heartbeat = setInterval(
      () => writeMarker(path, { startedAt, lastSeenAt: Date.now() }),
      HEARTBEAT_MS
    )
    heartbeat.unref?.()
  })
  target.on('responsive', () => {
    if (since === null) {
      return
    }
    stopHeartbeat()
    removeMarker(path)
    report(Date.now() - since, true)
    since = null
  })
  // A window closed mid-hang keeps its marker, so the next launch reports it as not recovered.
  target.on('closed', stopHeartbeat)
}

export function _resetWindowResponsivenessForTests(): void {
  reportsThisSession = 0
}
