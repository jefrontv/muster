import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProjectToolOpenTabRequest } from '../../shared/project-tool-open-tab-types'
import { pagesScopeKeyForRepo } from '../../shared/project-pages-space-key'
import type { RequestSendInput } from '../../shared/requests-api-types'
import { runProjectToolAgentOp, type ProjectToolAgentDeps } from './project-tool-agent-ops'
import { overviewFor, runRecord, METRICS } from './project-tool-agent-test-fixtures'
import { createProjectToolDataStore, type ProjectToolDataStore } from './project-tool-data-store'
import {
  projectToolService,
  registerProjectToolServices,
  resetProjectToolServicesForTests
} from './project-tool-services'

const PROJECT = pagesScopeKeyForRepo('repo-1')
const WORKTREE = 'repo-1::/work/site'
const SOURCE = { cwd: '/work/site/src', agent: 'claude-code', worktreeId: null }

let data: ProjectToolDataStore
let tabs: ProjectToolOpenTabRequest[]
let windowOpen: boolean

function deps(): ProjectToolAgentDeps {
  return {
    data,
    service: projectToolService,
    workspaces: () =>
      Promise.resolve({
        repos: [{ id: 'repo-1', path: '/work/site' }],
        worktrees: [{ id: WORKTREE, path: '/work/site' }],
        folderWorkspaces: []
      }),
    openTab: (request) => {
      tabs.push(request)
      return windowOpen
    },
    now: () => 5_000,
    newId: () => 'send-1'
  }
}

const run = (op: Parameters<typeof runProjectToolAgentOp>[1], args: Record<string, unknown>) =>
  runProjectToolAgentOp(deps(), op, args, SOURCE) as Promise<Record<string, unknown>>

beforeEach(() => {
  data = createProjectToolDataStore({ rootDir: mkdtempSync(join(tmpdir(), 'muster-agent-ops-')) })
  tabs = []
  windowOpen = true
})

afterEach(() => {
  resetProjectToolServicesForTests()
})

describe('open_request', () => {
  it('saves the request and opens its tab without sending', async () => {
    const result = await run('open_request', {
      method: 'post',
      url: 'https://api.example.com/users',
      headers: { Authorization: 'Bearer x' },
      body: { json: { name: 'Ada' } }
    })
    const [saved] = data.list(PROJECT, 'requests')
    expect(saved).toMatchObject({
      method: 'POST',
      name: 'POST api.example.com/users',
      createdAt: 5_000
    })
    expect(saved.body).toEqual({ kind: 'json', text: '{\n  "name": "Ada"\n}' })
    expect(result).toEqual({
      request_id: saved.id,
      name: saved.name,
      method: 'POST',
      url: 'https://api.example.com/users',
      tab: 'opened'
    })
    expect(tabs).toEqual([
      { worktreeId: WORKTREE, kind: 'requests', requestId: saved.id, label: saved.name }
    ])
  })

  it('sends once from the app and hands the tab that response', async () => {
    const sends: RequestSendInput[] = []
    registerProjectToolServices({
      sendRequest: (input) => {
        sends.push(input)
        return Promise.resolve({
          status: 201,
          statusText: 'Created',
          durationMs: 41.6,
          sizeBytes: 12,
          headers: [{ name: 'Content-Type', value: 'application/json', enabled: true }],
          body: { text: '{"id":1}', truncated: false }
        })
      }
    })
    const posted = await run('open_request', {
      method: 'POST',
      url: 'https://x.test/a',
      send: true
    })
    expect(posted.response).toEqual({
      status: 201,
      status_text: 'Created',
      time_ms: 42,
      size_bytes: 12,
      content_type: 'application/json',
      body: '{"id":1}'
    })
    expect(sends[0]).toMatchObject({
      sendId: 'send-1',
      worktreeId: WORKTREE,
      projectId: PROJECT,
      requestId: posted.request_id,
      method: 'POST'
    })
    expect(sends).toHaveLength(1)
    expect(tabs[0].autoSend).toBeUndefined()
    expect(tabs[0].response).toMatchObject({ status: 201, body: { text: '{"id":1}' } })
  })

  it('keeps the saved request when sending fails, and says when no window shows the tab', async () => {
    windowOpen = false
    const result = await run('open_request', { method: 'GET', url: 'https://x.test', send: true })
    expect(result.send_error).toBe('sendRequest is not available yet.')
    expect(result.tab).toBe('not opened: no Muster window is open')
    expect(data.list(PROJECT, 'requests')).toHaveLength(1)
  })

  it('refuses bad input before saving anything', async () => {
    await expect(run('open_request', { method: 'GET', url: 'ftp://x' })).rejects.toThrow(/http/)
    expect(data.list(PROJECT, 'requests')).toEqual([])
  })
})

describe('lighthouse ops', () => {
  it('starts a run and opens its tab', async () => {
    const start = vi.fn((input) =>
      Promise.resolve({
        ok: true as const,
        value: runRecord({ url: input.url, device: input.device })
      })
    )
    registerProjectToolServices({ startLighthouseRun: start })
    const result = await run('start_lighthouse', { url: 'https://example.com', device: 'desktop' })
    expect(start).toHaveBeenCalledWith({
      url: 'https://example.com/',
      device: 'desktop',
      categories: ['performance', 'accessibility', 'best-practices', 'seo'],
      projectId: PROJECT
    })
    expect(result).toMatchObject({ run_id: 'run-1', status: 'running', tab: 'opened' })
    expect(tabs).toEqual([
      { worktreeId: WORKTREE, kind: 'lighthouse', runId: 'run-1', url: 'https://example.com/' }
    ])
  })

  it('names a Lighthouse run and its tab', async () => {
    const start = vi.fn((input) =>
      Promise.resolve({
        ok: true as const,
        value: runRecord({ url: input.url, name: input.name })
      })
    )
    registerProjectToolServices({ startLighthouseRun: start })
    const result = await run('start_lighthouse', {
      url: 'https://example.com',
      name: '  Home (mobile)  '
    })
    expect(start).toHaveBeenCalledWith(expect.objectContaining({ name: 'Home (mobile)' }))
    expect(result).toMatchObject({ name: 'Home (mobile)' })
    expect(tabs[0]).toMatchObject({ kind: 'lighthouse', label: 'Home (mobile)' })
  })

  it('reports a still-running run after its wait slice', async () => {
    data.save(PROJECT, 'lighthouse-runs', runRecord())
    registerProjectToolServices({ waitForLighthouseRun: () => new Promise(() => {}) })
    const result = await run('wait_lighthouse', { run_id: 'run-1', wait_ms: 5 })
    expect(result).toMatchObject({ run_id: 'run-1', status: 'running' })
  })

  it('returns scores, vitals and top insights once the run is done', async () => {
    data.save(PROJECT, 'lighthouse-runs', runRecord())
    const done = runRecord({
      status: 'done',
      finishedAt: 9_000,
      scores: { performance: 0.874, seo: 1 },
      metrics: METRICS
    })
    registerProjectToolServices({
      waitForLighthouseRun: () => Promise.resolve(done),
      lighthouseOverview: () => Promise.resolve({ ok: true as const, value: overviewFor(done) })
    })
    const result = await run('wait_lighthouse', { run_id: 'run-1', wait_ms: 1_000 })
    expect(result.scores).toEqual({ performance: 87, seo: 100 })
    expect(result.vitals).toMatchObject({ lcp: { ms: 2100, score: 80 }, cls: { value: 0.012 } })
    expect((result.insights as { id: string }[]).map((insight) => insight.id)).toEqual([
      'lcp',
      'images'
    ])
    expect(result.lcp_element).toBe('img.hero')
  })

  it('saves agent notes and summaries against an existing run', async () => {
    data.save(PROJECT, 'lighthouse-runs', runRecord({ status: 'done' }))
    const note = await run('add_lighthouse_note', {
      run_id: 'run-1',
      target: 'metric:lcp',
      markdown: 'Preload the hero.'
    })
    expect(note).toMatchObject({ run_id: 'run-1', target: 'metric:lcp' })
    expect(data.list(PROJECT, 'lighthouse-notes')[0]).toMatchObject({
      target: { kind: 'metric', metricId: 'lcp' },
      author: { kind: 'agent', name: 'claude-code' },
      createdAt: 5_000
    })
    await run('set_lighthouse_summary', { run_id: 'run-1', markdown: '1. Hero image' })
    expect(data.get(PROJECT, 'lighthouse-summaries', 'run-1')).toMatchObject({
      runId: 'run-1',
      markdown: '1. Hero image'
    })
    await expect(
      run('add_lighthouse_note', { run_id: 'missing', target: 'run', markdown: 'x' })
    ).rejects.toThrow(/No Lighthouse run missing/)
  })

  it('lists runs newest first, filtered by url', async () => {
    data.save(PROJECT, 'lighthouse-runs', runRecord({ id: 'old', startedAt: 1 }))
    data.save(PROJECT, 'lighthouse-runs', runRecord({ id: 'new', startedAt: 2 }))
    data.save(PROJECT, 'lighthouse-runs', runRecord({ id: 'other', url: 'https://other.test/' }))
    const listed = await run('list_lighthouse_runs', { url: 'example.com' })
    expect((listed.runs as { run_id: string }[]).map((row) => row.run_id)).toEqual(['new', 'old'])
    expect(listed.total).toBe(2)
  })
})

it('refuses a caller outside every Muster project', async () => {
  await expect(
    runProjectToolAgentOp(deps(), 'list_lighthouse_runs', {}, { ...SOURCE, cwd: '/elsewhere' })
  ).rejects.toThrow(/No Muster project/)
})
