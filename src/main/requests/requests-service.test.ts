import { describe, expect, it, vi } from 'vitest'
import type { RequestSendInput } from '../../shared/requests-api-types'
import type { RequestSendResult } from '../../shared/requests-types'
import {
  clampRequestTimeout,
  createRequestsService,
  type RequestsServiceDeps
} from './requests-service'

const ok: RequestSendResult = {
  status: 200,
  statusText: 'OK',
  durationMs: 5,
  sizeBytes: 2,
  headers: [],
  body: { text: 'hi', truncated: false }
}

function input(overrides: Partial<RequestSendInput> = {}): RequestSendInput {
  return {
    sendId: 's1',
    worktreeId: 'r1::/x',
    projectId: 'repo:r1',
    requestId: 'req1',
    method: 'GET',
    url: 'http://localhost:3000/a',
    headers: [],
    queryParams: [{ name: 'q', value: '1', enabled: true }],
    body: { kind: 'none' },
    ...overrides
  }
}

function deps(overrides: Partial<RequestsServiceDeps> = {}): RequestsServiceDeps {
  return {
    resolveConnectionId: () => null,
    sendLocal: vi.fn(async () => ok),
    sendRemote: vi.fn(async () => ok),
    recordHistory: vi.fn(),
    now: () => 1000,
    ...overrides
  }
}

describe('createRequestsService', () => {
  it('sends locally and records history with the composed url', async () => {
    const d = deps()
    const result = await createRequestsService(d).send(input())
    expect(result).toBe(ok)
    expect(d.sendLocal).toHaveBeenCalledWith(
      expect.objectContaining({ url: 'http://localhost:3000/a?q=1', body: null }),
      expect.objectContaining({ timeoutMs: 30_000 })
    )
    expect(d.recordHistory).toHaveBeenCalledWith('repo:r1', {
      projectId: 'repo:r1',
      requestId: 'req1',
      method: 'GET',
      url: 'http://localhost:3000/a?q=1',
      status: 200,
      durationMs: 5,
      sentAt: 1000
    })
  })

  it('sends on the SSH host when the workspace has a connection', async () => {
    const d = deps({ resolveConnectionId: () => 'ssh-1' })
    await createRequestsService(d).send(input({ projectId: null }))
    expect(d.sendRemote).toHaveBeenCalledWith('ssh-1', expect.anything(), expect.anything())
    expect(d.sendLocal).not.toHaveBeenCalled()
    expect(d.recordHistory).not.toHaveBeenCalled()
  })

  it('turns a thrown network error into an error result and still records it', async () => {
    const failure = new TypeError('fetch failed', {
      cause: Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:3000'), {
        code: 'ECONNREFUSED'
      })
    })
    const d = deps({
      sendLocal: vi.fn(async () => {
        throw failure
      })
    })
    const result = await createRequestsService(d).send(input())
    expect(result.error).toBe('connect ECONNREFUSED 127.0.0.1:3000')
    expect(result.status).toBe(0)
    expect(d.recordHistory).toHaveBeenCalledWith(
      'repo:r1',
      expect.objectContaining({ status: null, error: 'connect ECONNREFUSED 127.0.0.1:3000' })
    )
  })

  it('cancels by sendId', async () => {
    const d = deps({
      sendLocal: (_message, { signal }) =>
        new Promise((_resolve, reject) =>
          signal.addEventListener('abort', () => reject(signal.reason))
        )
    })
    const service = createRequestsService(d)
    const pending = service.send(input())
    service.cancel('s1')
    expect((await pending).error).toBe('Cancelled.')
  })

  it('times out', async () => {
    vi.useFakeTimers()
    try {
      const d = deps({
        sendLocal: (_message, { signal }) =>
          new Promise((_resolve, reject) =>
            signal.addEventListener('abort', () => reject(signal.reason))
          )
      })
      const pending = createRequestsService(d).send(input({ timeoutMs: 2000 }))
      await vi.advanceTimersByTimeAsync(2000)
      expect((await pending).error).toBe('Timed out after 2s.')
    } finally {
      vi.useRealTimers()
    }
  })

  it('keeps sending when history cannot be written', async () => {
    const d = deps({
      recordHistory: () => {
        throw new Error('disk full')
      }
    })
    expect(await createRequestsService(d).send(input())).toBe(ok)
  })
})

describe('clampRequestTimeout', () => {
  it('defaults and clamps', () => {
    expect(clampRequestTimeout(undefined)).toBe(30_000)
    expect(clampRequestTimeout(10)).toBe(1000)
    expect(clampRequestTimeout(Number.NaN)).toBe(30_000)
    expect(clampRequestTimeout(1e9)).toBe(600_000)
  })
})
