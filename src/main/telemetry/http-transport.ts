// Batched, gzip, retrying HTTP transport for usage events. The queue is the
// source of truth: a batch leaves it only after the server accepts or
// definitively rejects it, so a crash mid-send re-sends rather than loses.

import { gzipSync } from 'node:zlib'
import type { TelemetryEventQueue, QueuedEvent } from './event-queue'
import { buildEnvelope, type EnvelopeCommon, type TelemetryEnvelope } from './telemetry-envelope'

export type TelemetryFetch = (
  url: string,
  init: {
    method: 'POST'
    headers: Record<string, string>
    body: Uint8Array
    signal: AbortSignal
  }
) => Promise<{ status: number; headers: { get(name: string): string | null } }>

export type TelemetryTransportOptions = {
  readonly queue: TelemetryEventQueue
  readonly fetch: TelemetryFetch
  readonly url: () => string
  readonly headers: () => Record<string, string>
  readonly identity: () => { installId: string; common: EnvelopeCommon } | null
  readonly onSent?: (envelope: TelemetryEnvelope) => void
  readonly now?: () => number
  readonly random?: () => number
  readonly flushIntervalMs?: number
  readonly flushAtEvents?: number
}

// The server allows 60 batches per install per hour; idle flushes stay well under that.
const FLUSH_INTERVAL_MS = 5 * 60_000
const FLUSH_AT_EVENTS = 50
const MAX_EVENTS_PER_BATCH = 50
const MAX_BATCH_JSON_BYTES = 64 * 1024
const REQUEST_TIMEOUT_MS = 15_000
const MIN_BACKOFF_MS = 60_000
const MAX_BACKOFF_MS = 60 * 60_000
const AUTH_FAILURE_PAUSE_MS = 24 * 60 * 60_000

export type FlushOutcome = 'sent' | 'dropped' | 'retry' | 'idle' | 'waiting'

export class TelemetryHttpTransport {
  private timer: ReturnType<typeof setInterval> | null = null
  private inFlight: Promise<FlushOutcome> | null = null
  private nextAttemptAt = 0
  private failures = 0
  private readonly now: () => number
  private readonly random: () => number

  constructor(private readonly options: TelemetryTransportOptions) {
    this.now = options.now ?? Date.now
    this.random = options.random ?? Math.random
  }

  start(): void {
    if (this.timer) {
      return
    }
    this.timer = setInterval(() => {
      void this.flush()
    }, this.options.flushIntervalMs ?? FLUSH_INTERVAL_MS)
    if (typeof this.timer === 'object' && 'unref' in this.timer) {
      this.timer.unref()
    }
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer)
      this.timer = null
    }
  }

  enqueue(event: QueuedEvent): void {
    this.options.queue.push(event)
    if (this.options.queue.size >= (this.options.flushAtEvents ?? FLUSH_AT_EVENTS)) {
      void this.flush()
    }
  }

  /** Forget any backoff, e.g. after the user resets their ID. */
  resetBackoff(): void {
    this.failures = 0
    this.nextAttemptAt = 0
  }

  flush(): Promise<FlushOutcome> {
    if (this.inFlight) {
      return this.inFlight
    }
    this.inFlight = this.sendOneBatch().finally(() => {
      this.inFlight = null
    })
    return this.inFlight
  }

  async shutdown(timeoutMs: number): Promise<void> {
    this.stop()
    let timeout: ReturnType<typeof setTimeout> | null = null
    try {
      await Promise.race([
        this.flush(),
        new Promise<void>((resolve) => {
          timeout = setTimeout(resolve, timeoutMs)
        })
      ])
    } finally {
      if (timeout) {
        clearTimeout(timeout)
      }
      this.options.queue.persistNow()
    }
  }

  private takeBatch(): QueuedEvent[] {
    const candidates = this.options.queue.peek(MAX_EVENTS_PER_BATCH)
    const batch: QueuedEvent[] = []
    let bytes = 0
    for (const event of candidates) {
      bytes += Buffer.byteLength(JSON.stringify(event))
      if (batch.length > 0 && bytes > MAX_BATCH_JSON_BYTES) {
        break
      }
      batch.push(event)
    }
    return batch
  }

  private async sendOneBatch(): Promise<FlushOutcome> {
    if (this.now() < this.nextAttemptAt) {
      return 'waiting'
    }
    const identity = this.options.identity()
    const batch = this.takeBatch()
    if (!identity || batch.length === 0) {
      return 'idle'
    }
    const envelope = buildEnvelope(identity.installId, identity.common, batch, new Date(this.now()))
    let status: number
    let retryAfter: string | null
    try {
      const response = await this.options.fetch(this.options.url(), {
        method: 'POST',
        headers: {
          ...this.options.headers(),
          'Content-Type': 'application/json',
          'Content-Encoding': 'gzip'
        },
        body: gzipSync(JSON.stringify(envelope)),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
      })
      status = response.status
      retryAfter = response.headers.get('retry-after')
    } catch {
      this.backOff(null)
      return 'retry'
    }
    if (status >= 200 && status < 300) {
      this.options.queue.drop(batch.length)
      this.failures = 0
      this.options.onSent?.(envelope)
      return 'sent'
    }
    if (status === 400 || status === 413 || status === 422) {
      // Why: a schema mismatch never heals by retrying, and must not wedge the queue behind it.
      this.options.queue.drop(batch.length)
      return 'dropped'
    }
    if (status === 401 || status === 403) {
      this.options.queue.drop(batch.length)
      this.nextAttemptAt = this.now() + AUTH_FAILURE_PAUSE_MS
      return 'dropped'
    }
    this.backOff(status === 429 ? retryAfter : null)
    return 'retry'
  }

  private backOff(retryAfter: string | null): void {
    this.failures += 1
    const retryAfterSeconds = retryAfter === null ? Number.NaN : Number(retryAfter)
    if (Number.isFinite(retryAfterSeconds) && retryAfterSeconds >= 0) {
      this.nextAttemptAt = this.now() + Math.min(retryAfterSeconds * 1000, MAX_BACKOFF_MS)
      return
    }
    const base = Math.min(MAX_BACKOFF_MS, MIN_BACKOFF_MS * 2 ** (this.failures - 1))
    // Jitter keeps a fleet that went offline together from retrying in lockstep.
    this.nextAttemptAt = this.now() + Math.round(base * (0.5 + this.random()))
  }
}
