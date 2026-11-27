// Disk-backed FIFO of validated usage events waiting to be sent, so a quit or
// an offline stretch loses nothing. Oldest events drop first once a cap is hit.

import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

export type QueuedEvent = {
  readonly name: string
  readonly ts: string
  readonly session_id: string
  readonly seq: number
  readonly props: Record<string, unknown>
}

export type EventQueueOptions = {
  readonly filePath: string | null
  readonly maxEvents?: number
  readonly maxBytes?: number
  readonly persistDelayMs?: number
}

const DEFAULT_MAX_EVENTS = 2_000
const DEFAULT_MAX_BYTES = 1024 * 1024
const DEFAULT_PERSIST_DELAY_MS = 1_000

function isQueuedEvent(value: unknown): value is QueuedEvent {
  if (value === null || typeof value !== 'object') {
    return false
  }
  const v = value as Record<string, unknown>
  return (
    typeof v.name === 'string' &&
    typeof v.ts === 'string' &&
    typeof v.session_id === 'string' &&
    typeof v.seq === 'number' &&
    v.props !== null &&
    typeof v.props === 'object'
  )
}

export class TelemetryEventQueue {
  private events: { event: QueuedEvent; bytes: number }[] = []
  private totalBytes = 0
  private persistTimer: ReturnType<typeof setTimeout> | null = null
  private readonly maxEvents: number
  private readonly maxBytes: number
  private readonly persistDelayMs: number

  constructor(private readonly options: EventQueueOptions) {
    this.maxEvents = options.maxEvents ?? DEFAULT_MAX_EVENTS
    this.maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES
    this.persistDelayMs = options.persistDelayMs ?? DEFAULT_PERSIST_DELAY_MS
  }

  load(): void {
    if (!this.options.filePath) {
      return
    }
    let text: string
    try {
      text = readFileSync(this.options.filePath, 'utf8')
    } catch {
      return
    }
    for (const line of text.split('\n')) {
      if (!line.trim()) {
        continue
      }
      try {
        const parsed: unknown = JSON.parse(line)
        if (isQueuedEvent(parsed)) {
          this.append(parsed, Buffer.byteLength(line) + 1)
        }
      } catch {
        // A crash mid-write can leave a half line; skip it.
      }
    }
  }

  get size(): number {
    return this.events.length
  }

  push(event: QueuedEvent): void {
    this.append(event, Buffer.byteLength(JSON.stringify(event)) + 1)
    this.schedulePersist()
  }

  peek(count: number): QueuedEvent[] {
    return this.events.slice(0, count).map((entry) => entry.event)
  }

  drop(count: number): void {
    const removed = this.events.splice(0, count)
    for (const entry of removed) {
      this.totalBytes -= entry.bytes
    }
    this.schedulePersist()
  }

  clear(): void {
    this.events = []
    this.totalBytes = 0
    this.persistNow()
  }

  persistNow(): void {
    if (this.persistTimer) {
      clearTimeout(this.persistTimer)
      this.persistTimer = null
    }
    const filePath = this.options.filePath
    if (!filePath) {
      return
    }
    try {
      mkdirSync(dirname(filePath), { recursive: true })
      const body = this.events.map((entry) => JSON.stringify(entry.event)).join('\n')
      const tmp = `${filePath}.tmp`
      writeFileSync(tmp, body.length > 0 ? `${body}\n` : '', { encoding: 'utf8', mode: 0o600 })
      renameSync(tmp, filePath)
    } catch (error) {
      console.warn('[telemetry] could not persist the event queue:', error)
    }
  }

  private append(event: QueuedEvent, bytes: number): void {
    this.events.push({ event, bytes })
    this.totalBytes += bytes
    while (
      this.events.length > 0 &&
      (this.events.length > this.maxEvents || this.totalBytes > this.maxBytes)
    ) {
      const dropped = this.events.shift()
      this.totalBytes -= dropped?.bytes ?? 0
    }
  }

  private schedulePersist(): void {
    if (this.persistTimer || !this.options.filePath) {
      return
    }
    this.persistTimer = setTimeout(() => {
      this.persistTimer = null
      this.persistNow()
    }, this.persistDelayMs)
    if (typeof this.persistTimer === 'object' && 'unref' in this.persistTimer) {
      this.persistTimer.unref()
    }
  }
}
