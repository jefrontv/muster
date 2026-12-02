import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
import type { LighthouseProgressEvent } from '../../shared/lighthouse-api-types'
import {
  createProjectToolDataStore,
  type ProjectToolDataStore
} from '../project-tool-data/project-tool-data-store'
import type { LighthouseEngine, LighthouseEngineResult } from './lighthouse-engine'
import { createLighthouseReportService } from './lighthouse-report-service'
import { CANCELLED_MESSAGE, createLighthouseRunner, LIGHTHOUSE_RUNS } from './lighthouse-runner'

vi.mock('electron', () => ({ app: {}, utilityProcess: {} }))

const PROJECT = 'repo:abc'
const fixture = readFileSync(
  join(__dirname, '..', '..', 'shared', '__fixtures__', 'lighthouse-bbc-mobile.json'),
  'utf8'
)

type Pending = {
  resolve: (result: LighthouseEngineResult) => void
  reject: (error: Error) => void
  cancel: Mock<() => void>
}

let dir: string
let store: ProjectToolDataStore
let pending: Pending[]
let events: LighthouseProgressEvent[]
let ids: number

const engine: LighthouseEngine = (_options, onPhase) => {
  let entry!: Pending
  const result = new Promise<LighthouseEngineResult>((resolve, reject) => {
    entry = { resolve, reject, cancel: vi.fn(() => reject(new Error('killed'))) }
  })
  pending.push(entry)
  onPhase('launching', 'Starting Chrome')
  return { result, cancel: entry.cancel }
}

function makeRunner(timeoutMs = 60_000) {
  return createLighthouseRunner({
    store,
    engine,
    emitProgress: (event) => events.push(event),
    newRunId: () => `run-${++ids}`,
    timeoutMs
  })
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'lighthouse-runner-'))
  store = createProjectToolDataStore({ rootDir: dir })
  pending = []
  events = []
  ids = 0
})

afterEach(() => {
  vi.useRealTimers()
  rmSync(dir, { recursive: true, force: true })
})

const input = { projectId: PROJECT, url: 'www.bbc.com', device: 'mobile' as const, categories: [] }

describe('createLighthouseRunner', () => {
  it('saves a running record at once, then the scores, metrics and both reports', async () => {
    const runner = makeRunner()
    const started = runner.start(input)
    expect(started).toMatchObject({
      ok: true,
      value: { status: 'running', url: 'https://www.bbc.com/' }
    })
    const done = runner.wait(PROJECT, 'run-1')
    pending[0].resolve({ json: fixture, html: '<html></html>' })
    const record = await done
    expect(record).toMatchObject({
      status: 'done',
      reportFile: 'run-1.json',
      scores: { performance: 0.33 }
    })
    expect(record.metrics?.lcp.score).toBe(0)
    expect(store.readFile(PROJECT, 'run-1.html')).toBe('<html></html>')
    expect(events.map((event) => event.phase)).toEqual(['launching', 'saving', 'done'])
  })

  it('fails with a readable message when Lighthouse could not load the page', async () => {
    const runner = makeRunner()
    runner.start(input)
    const failedReport = JSON.stringify({
      ...JSON.parse(fixture),
      runtimeError: { code: 'DNS_FAILURE', message: 'DNS servers could not resolve' }
    })
    pending[0].resolve({ json: failedReport, html: '' })
    const record = await runner.wait(PROJECT, 'run-1')
    expect(record.status).toBe('failed')
    expect(record.error).toMatch(/Could not find that site/)
    expect(record.reportFile).toBeNull()
  })

  it('rejects bad input and a second run in the same project', () => {
    const runner = makeRunner()
    expect(runner.start({ ...input, url: 'file:///etc/hosts' })).toMatchObject({ ok: false })
    expect(runner.start({ ...input, projectId: 'nope' })).toMatchObject({ ok: false })
    expect(runner.start(input).ok).toBe(true)
    expect(runner.start(input)).toMatchObject({ ok: false, code: 'invalid' })
  })

  it('runs one test at a time across projects', async () => {
    const runner = makeRunner()
    runner.start(input)
    runner.start({ ...input, projectId: 'repo:other' })
    expect(pending).toHaveLength(1)
    expect(events.at(-1)?.message).toMatch(/Waiting/)
    pending[0].resolve({ json: fixture, html: 'h' })
    await runner.wait(PROJECT, 'run-1')
    await flush()
    expect(pending).toHaveLength(2)
  })

  it('cancels a running test and kills its browser', async () => {
    const runner = makeRunner()
    runner.start(input)
    runner.cancel(PROJECT, 'run-1')
    expect(pending[0].cancel).toHaveBeenCalled()
    const record = await runner.wait(PROJECT, 'run-1')
    expect(record).toMatchObject({ status: 'failed', error: CANCELLED_MESSAGE })
    expect(runner.start(input).ok).toBe(true)
  })

  it('times out a run that never finishes', async () => {
    vi.useFakeTimers()
    const runner = makeRunner(1000)
    runner.start(input)
    const waiting = runner.wait(PROJECT, 'run-1')
    await vi.advanceTimersByTimeAsync(1001)
    expect(pending[0].cancel).toHaveBeenCalled()
    expect((await waiting).error).toMatch(/stopped after/)
  })

  it('marks a run left running by an earlier session as interrupted', async () => {
    store.save(PROJECT, LIGHTHOUSE_RUNS, {
      id: 'stale',
      projectId: PROJECT,
      url: 'https://a.com/',
      device: 'mobile',
      categories: ['seo'],
      status: 'running',
      startedAt: 1,
      browser: 'chrome',
      scores: {},
      metrics: null,
      reportFile: null
    })
    const runner = makeRunner()
    expect((await runner.wait(PROJECT, 'stale')).status).toBe('failed')
    await expect(runner.wait(PROJECT, 'missing')).rejects.toThrow(/No Lighthouse run/)
  })
})

describe('createLighthouseReportService', () => {
  it('serves the overview, one audit and the report path from the stored run', async () => {
    const runner = makeRunner()
    runner.start(input)
    pending[0].resolve({ json: fixture, html: '<html></html>' })
    await runner.wait(PROJECT, 'run-1')
    const reports = createLighthouseReportService(store)
    const overview = reports.overview(PROJECT, 'run-1')
    expect(overview.ok && overview.value.insights.length).toBeGreaterThan(5)
    expect(overview.ok && overview.value.comparison).toBeNull()
    const audit = reports.audit(PROJECT, 'run-1', 'unused-javascript')
    expect(audit.ok && audit.value.items.length).toBeGreaterThan(0)
    expect(reports.audit(PROJECT, 'run-1', 'nope')).toMatchObject({ ok: false, code: 'not_found' })
    const html = reports.reportPath(PROJECT, 'run-1', 'html')
    expect(html.ok && html.value.endsWith('run-1.html')).toBe(true)
    const files = reports.reportFiles(PROJECT, 'run-1')
    expect(files.ok && files.value.map((file) => file.name)).toEqual(['run-1.json', 'run-1.html'])
  })

  it('compares with the previous run of the same URL and device', async () => {
    const runner = makeRunner()
    for (const id of ['run-1', 'run-2']) {
      runner.start(input)
      pending.at(-1)?.resolve({ json: fixture, html: 'h' })
      await runner.wait(PROJECT, id)
      await flush()
    }
    const overview = createLighthouseReportService(store).overview(PROJECT, 'run-2')
    expect(overview.ok && overview.value.comparison?.previousRunId).toBe('run-1')
  })

  it('explains why a run has no overview', () => {
    const runner = makeRunner()
    runner.start(input)
    const reports = createLighthouseReportService(store)
    expect(reports.overview(PROJECT, 'run-1')).toMatchObject({ ok: false, code: 'invalid' })
    expect(reports.overview(PROJECT, 'zzz')).toMatchObject({ ok: false, code: 'not_found' })
  })
})
