import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { RuntimeClient } from '../runtime-client'
import { formatLighthouseRun, LIGHTHOUSE_HANDLERS } from './lighthouse'
import { formatRequestResult, REQUEST_HANDLERS } from './request'

type Call = { method: string; params: Record<string, unknown> }

function fakeClient(answer: (params: Record<string, unknown>) => unknown): {
  client: RuntimeClient
  calls: Call[]
} {
  const calls: Call[] = []
  const client = {
    isRemote: false,
    call: (method: string, params: Record<string, unknown>) => {
      calls.push({ method, params })
      return Promise.resolve({
        id: '1',
        ok: true,
        result: answer(params),
        _meta: { runtimeId: 'r' }
      })
    }
  } as unknown as RuntimeClient
  return { client, calls }
}

afterEach(() => {
  vi.restoreAllMocks()
  process.exitCode = undefined
})

describe('muster request', () => {
  it('sends the parsed flags to the app and writes the .http file', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const cwd = mkdtempSync(join(tmpdir(), 'muster-cli-request-'))
    const { client, calls } = fakeClient(() => ({ request_id: 'r1', tab: 'opened' }))
    const flags = new Map<string, string | boolean>([
      ['method', 'POST'],
      ['url', 'https://x.test/a'],
      ['headers', '{"X-Key":"1"}'],
      ['body-json', '{"a":1}'],
      ['save-http', 'a.http']
    ])
    await REQUEST_HANDLERS['request send']({ flags, client, cwd, json: false })
    expect(calls[0]).toMatchObject({
      method: 'projectTools.run',
      params: {
        op: 'open_request',
        cwd,
        args: {
          method: 'POST',
          url: 'https://x.test/a',
          headers: { 'X-Key': '1' },
          body: { json: { a: 1 } },
          send: true
        }
      }
    })
    expect(readFileSync(join(cwd, 'a.http'), 'utf-8')).toContain('POST https://x.test/a')
  })

  it('refuses a bad request before calling the app', async () => {
    const { client, calls } = fakeClient(() => ({}))
    const flags = new Map<string, string | boolean>([
      ['method', 'GET'],
      ['url', 'x.test']
    ])
    await expect(
      REQUEST_HANDLERS['request open']({ flags, client, cwd: '/tmp', json: false })
    ).rejects.toThrow(/'url' must start with/)
    expect(calls).toEqual([])
  })

  it('formats the response summary', () => {
    expect(
      formatRequestResult({
        request_id: 'r1',
        method: 'GET',
        url: 'https://x.test',
        tab: 'opened',
        response: { status: 200, status_text: 'OK', time_ms: 12, size_bytes: 2, body: '{}' }
      })
    ).toBe(
      'request_id: r1\nGET https://x.test\ntab: opened\nresponse: 200 OK (12 ms, 2 bytes)\n\n{}'
    )
  })
})

describe('muster lighthouse', () => {
  it('starts a run, waits in slices and exits 0 when done', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const { client, calls } = fakeClient((params) =>
      params.op === 'start_lighthouse'
        ? { run_id: 'run-1', status: 'running' }
        : { run_id: 'run-1', status: 'done', scores: { performance: 90 } }
    )
    const flags = new Map<string, string | boolean>([['url', 'https://x.test']])
    await LIGHTHOUSE_HANDLERS['lighthouse run']({ flags, client, cwd: '/tmp', json: true })
    expect(calls.map((call) => call.params.op)).toEqual(['start_lighthouse', 'wait_lighthouse'])
    expect(calls[1].params.args).toEqual({ run_id: 'run-1', wait_ms: 10_000 })
    expect(process.exitCode).toBe(0)
  })

  it('formats scores, vitals and insights', () => {
    expect(
      formatLighthouseRun({
        run_id: 'run-1',
        status: 'done',
        scores: { performance: 87, seo: null },
        vitals: { lcp: { ms: 2100 }, cls: { value: 0.01 } },
        insights: [{ severity: 'high', title: 'LCP image loads late' }]
      })
    ).toBe(
      'run_id: run-1\nstatus: done\nscores: performance 87, seo -\nvitals: lcp 2100 ms, cls 0.01\n  [high] LCP image loads late'
    )
  })
})
