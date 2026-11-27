import { appendFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TelemetryEventQueue, type QueuedEvent } from './event-queue'
import { TelemetryHttpTransport, type TelemetryFetch } from './http-transport'
import type { TelemetryEnvelope } from './telemetry-envelope'

const COMMON = {
  app_version: '1.16.5',
  platform: 'darwin',
  arch: 'arm64',
  os_release: '25.6.0',
  channel: 'stable' as const,
  locale: 'en'
}

function makeEvent(seq: number, name = 'app_opened'): QueuedEvent {
  return {
    name,
    ts: '2026-11-27T00:00:00.000Z',
    session_id: 'ffffffff-ffff-4fff-8fff-ffffffffffff',
    seq,
    props: {}
  }
}

function respond(status: number, retryAfter: string | null = null) {
  return {
    status,
    headers: { get: (name: string) => (name === 'retry-after' ? retryAfter : null) }
  }
}

let dir: string
let now: number

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'muster-telemetry-'))
  now = 1_000_000
})
afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
})

function setup(fetchImpl: TelemetryFetch, queueOptions: { maxEvents?: number } = {}) {
  const queue = new TelemetryEventQueue({ filePath: join(dir, 'queue.ndjson'), ...queueOptions })
  const sent: TelemetryEnvelope[] = []
  const transport = new TelemetryHttpTransport({
    queue,
    fetch: fetchImpl,
    url: () => 'https://ingest.test/telemetry/ingest',
    headers: () => ({ 'X-Muster-Telemetry-Key': 'k' }),
    identity: () => ({ installId: '00000000-0000-4000-8000-000000000000', common: COMMON }),
    onSent: (envelope) => sent.push(envelope),
    now: () => now,
    random: () => 0.5
  })
  return { queue, transport, sent }
}

describe('TelemetryHttpTransport', () => {
  it('posts a gzip envelope with the key header and empties the queue on 2xx', async () => {
    const fetchMock = vi.fn<TelemetryFetch>(async () => respond(200))
    const { queue, transport, sent } = setup(fetchMock)
    transport.enqueue(makeEvent(0))
    transport.enqueue(makeEvent(1))
    await expect(transport.flush()).resolves.toBe('sent')

    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe('https://ingest.test/telemetry/ingest')
    expect(init.headers).toMatchObject({
      'X-Muster-Telemetry-Key': 'k',
      'Content-Encoding': 'gzip',
      'Content-Type': 'application/json'
    })
    const envelope = JSON.parse(gunzipSync(init.body).toString('utf8')) as TelemetryEnvelope
    expect(envelope).toMatchObject({
      schema: 1,
      install_id: '00000000-0000-4000-8000-000000000000',
      common: COMMON
    })
    expect(envelope.events.map((e) => e.seq)).toEqual([0, 1])
    expect(queue.size).toBe(0)
    expect(sent).toHaveLength(1)
  })

  it('keeps the batch and honours Retry-After on 429', async () => {
    const fetchMock = vi.fn<TelemetryFetch>(async () => respond(429, '120'))
    const { queue, transport } = setup(fetchMock)
    transport.enqueue(makeEvent(0))
    await expect(transport.flush()).resolves.toBe('retry')
    expect(queue.size).toBe(1)
    now += 119_000
    await expect(transport.flush()).resolves.toBe('waiting')
    now += 2_000
    fetchMock.mockResolvedValueOnce(respond(200))
    await expect(transport.flush()).resolves.toBe('sent')
    expect(queue.size).toBe(0)
  })

  it('drops a batch the server rejects as malformed so it cannot wedge the queue', async () => {
    const { queue, transport } = setup(vi.fn<TelemetryFetch>(async () => respond(400)))
    transport.enqueue(makeEvent(0))
    await expect(transport.flush()).resolves.toBe('dropped')
    expect(queue.size).toBe(0)
  })

  it('backs off exponentially from one minute on network errors and server errors', async () => {
    const fetchMock = vi.fn<TelemetryFetch>(async () => {
      throw new Error('offline')
    })
    const { queue, transport } = setup(fetchMock)
    transport.enqueue(makeEvent(0))
    await transport.flush()
    now += 59_000
    await expect(transport.flush()).resolves.toBe('waiting')
    now += 2_000
    fetchMock.mockResolvedValueOnce(respond(503))
    await expect(transport.flush()).resolves.toBe('retry')
    now += 100_000
    await expect(transport.flush()).resolves.toBe('waiting')
    expect(queue.size).toBe(1)
  })

  it('pauses for a day after the key is refused', async () => {
    const fetchMock = vi.fn<TelemetryFetch>(async () => respond(401))
    const { transport } = setup(fetchMock)
    transport.enqueue(makeEvent(0))
    await transport.flush()
    transport.enqueue(makeEvent(1))
    now += 60 * 60_000
    await expect(transport.flush()).resolves.toBe('waiting')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('flushes on its own once 50 events are queued', async () => {
    const fetchMock = vi.fn<TelemetryFetch>(async () => respond(200))
    const { transport } = setup(fetchMock)
    for (let i = 0; i < 50; i++) {
      transport.enqueue(makeEvent(i))
    }
    await transport.flush()
    expect(fetchMock).toHaveBeenCalled()
  })
})

describe('TelemetryEventQueue', () => {
  it('survives a restart through its file and drops oldest past the cap', () => {
    const filePath = join(dir, 'queue.ndjson')
    const queue = new TelemetryEventQueue({ filePath, maxEvents: 3 })
    for (let i = 0; i < 5; i++) {
      queue.push(makeEvent(i))
    }
    queue.persistNow()
    expect(readFileSync(filePath, 'utf8').trim().split('\n')).toHaveLength(3)

    const reloaded = new TelemetryEventQueue({ filePath, maxEvents: 3 })
    reloaded.load()
    expect(reloaded.peek(10).map((e) => e.seq)).toEqual([2, 3, 4])
  })

  it('skips malformed lines left by a crash', () => {
    const filePath = join(dir, 'queue.ndjson')
    const queue = new TelemetryEventQueue({ filePath })
    queue.push(makeEvent(7))
    queue.persistNow()
    appendFileSync(filePath, '{"name":"half')
    const reloaded = new TelemetryEventQueue({ filePath })
    reloaded.load()
    expect(reloaded.size).toBe(1)
  })
})
