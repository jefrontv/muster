import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { SiteMcpContext } from './site-mcp-context'
import { call, createFakeContext } from './site-mcp-fake-context'
import { listSiteMcpToolDescriptors } from './site-mcp-tools'

type Op = Parameters<NonNullable<SiteMcpContext['projectToolOp']>>[0]

function withOps(
  answer: (op: Op, args: Record<string, unknown>) => unknown,
  overrides: Partial<SiteMcpContext> = {}
): { context: SiteMcpContext; calls: [Op, Record<string, unknown>][] } {
  const calls: [Op, Record<string, unknown>][] = []
  const context: SiteMcpContext = {
    ...createFakeContext(),
    ...overrides,
    projectToolOp: (op, args) => {
      calls.push([op, args])
      return Promise.resolve(answer(op, args))
    }
  }
  return { context, calls }
}

describe('Requests and Lighthouse MCP tools', () => {
  it('are listed for every agent', () => {
    const names = listSiteMcpToolDescriptors(createFakeContext()).map((tool) => tool.name)
    expect(names).toEqual(
      expect.arrayContaining([
        'open_request',
        'run_lighthouse',
        'get_lighthouse_audit',
        'add_lighthouse_note',
        'set_lighthouse_summary',
        'list_lighthouse_runs'
      ])
    )
  })

  it('opens a request in the app, then writes the .http file in cwd', async () => {
    const cwd = mkdtempSync(join(tmpdir(), 'muster-mcp-request-'))
    const { context, calls } = withOps(() => ({ request_id: 'r1', tab: 'opened' }), { cwd })
    const result = await call(context, 'open_request', {
      method: 'GET',
      url: 'https://x.test/ping',
      save_http_file: 'ping.http'
    })
    expect(result.isError).toBe(false)
    expect(calls).toEqual([['open_request', { method: 'GET', url: 'https://x.test/ping' }]])
    expect(result.payload).toMatchObject({ request_id: 'r1', http_file: join(cwd, 'ping.http') })
    expect(readFileSync(join(cwd, 'ping.http'), 'utf-8')).toContain('GET https://x.test/ping')
  })

  it('refuses a bad request without calling the app', async () => {
    const { context, calls } = withOps(() => ({}))
    const result = await call(context, 'open_request', { method: 'GET', url: 'x.test' })
    expect(result.isError).toBe(true)
    expect(calls).toEqual([])
  })

  it('starts a run and holds until it finishes', async () => {
    let waits = 0
    const { context, calls } = withOps((op) => {
      if (op === 'start_lighthouse') {
        return { run_id: 'run-1', status: 'running', tab: 'opened' }
      }
      waits += 1
      return waits < 2
        ? { run_id: 'run-1', status: 'running' }
        : { run_id: 'run-1', status: 'done', scores: { performance: 91 } }
    })
    const result = await call(context, 'run_lighthouse', { url: 'https://x.test', wait_seconds: 0 })
    expect(calls[0]).toEqual(['start_lighthouse', { url: 'https://x.test' }])
    expect(calls[1]).toEqual(['wait_lighthouse', { run_id: 'run-1', wait_ms: 0 }])
    // A zero wait returns whatever is true now, with the way to keep waiting.
    expect(result.payload).toMatchObject({ status: 'running', tab: 'opened' })
    expect(result.payload.next_step).toMatch(/run_lighthouse with run_id "run-1"/)
    const done = await call(context, 'run_lighthouse', { run_id: 'run-1', wait_seconds: 0 })
    expect(done.payload).toEqual({ run_id: 'run-1', status: 'done', scores: { performance: 91 } })
  })

  it('says so when this build has no bridge for them', async () => {
    const result = await call(
      { ...createFakeContext(), projectToolOp: undefined },
      'list_lighthouse_runs',
      {}
    )
    expect(result.isError).toBe(true)
    expect(result.payload.error).toMatch(/no Requests or Lighthouse tools/)
  })
})
