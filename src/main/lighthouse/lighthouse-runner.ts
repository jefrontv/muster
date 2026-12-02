// Queues Lighthouse runs, keeps their records current and stores the finished reports.
import { randomUUID } from 'node:crypto'
import type {
  LighthouseProgressEvent,
  LighthouseProgressPhase,
  LighthouseStartInput
} from '../../shared/lighthouse-api-types'
import type { LighthouseRunRecord } from '../../shared/lighthouse-types'
import { parseLighthouseReport } from '../../shared/lighthouse-report-json'
import {
  lighthouseMetricsFromReport,
  lighthouseScoresFromReport
} from '../../shared/lighthouse-report-metrics'
import type { ProjectToolDataResult } from '../../shared/project-tool-data-types'
import { isProjectToolDataProjectId } from '../../shared/project-tool-data-project-id'
import {
  ProjectToolDataError,
  type ProjectToolDataStore
} from '../project-tool-data/project-tool-data-store'
import type { LighthouseEngine, LighthouseEngineHandle } from './lighthouse-engine'
import {
  LIGHTHOUSE_RUN_TIMEOUT_MS,
  lighthouseCategoriesToRun,
  lighthouseRuntimeErrorMessage,
  lighthouseTimeoutMessage,
  normalizeLighthouseUrl
} from './lighthouse-run-settings'

export const LIGHTHOUSE_RUNS = 'lighthouse-runs'
export const CANCELLED_MESSAGE = 'Cancelled.'
const INTERRUPTED_MESSAGE = 'Muster closed before this test finished.'

export function lighthouseReportFileName(runId: string, format: 'json' | 'html'): string {
  return `${runId}.${format}`
}

type RunnerStore = Pick<ProjectToolDataStore, 'get' | 'list' | 'save' | 'writeFile'>

type RunnerDeps = {
  store: RunnerStore
  engine: LighthouseEngine
  emitProgress: (event: LighthouseProgressEvent) => void
  now?: () => number
  newRunId?: () => string
  timeoutMs?: number
}

type Job = {
  record: LighthouseRunRecord
  handle: LighthouseEngineHandle | null
  finished: boolean
}

function invalid<T>(message: string): ProjectToolDataResult<T> {
  return { ok: false, code: 'invalid', message }
}

export type LighthouseRunner = ReturnType<typeof createLighthouseRunner>

export function createLighthouseRunner({
  store,
  engine,
  emitProgress,
  now = Date.now,
  newRunId = () => randomUUID(),
  timeoutMs = LIGHTHOUSE_RUN_TIMEOUT_MS
}: RunnerDeps) {
  // One run at a time across projects: parallel runs share the CPU and skew each other's scores.
  const queue: Job[] = []
  const jobsByProject = new Map<string, Job>()
  const waiters = new Map<string, ((record: LighthouseRunRecord) => void)[]>()
  let current: Job | null = null

  function emit(
    record: LighthouseRunRecord,
    phase: LighthouseProgressPhase,
    message: string
  ): void {
    emitProgress({ projectId: record.projectId, runId: record.id, phase, message })
  }

  function settle(job: Job, patch: Partial<LighthouseRunRecord>): void {
    if (job.finished) {
      return
    }
    job.finished = true
    jobsByProject.delete(job.record.projectId)
    const index = queue.indexOf(job)
    if (index !== -1) {
      queue.splice(index, 1)
    }
    const record = { ...job.record, ...patch, finishedAt: now() }
    try {
      job.record = store.save(record.projectId, LIGHTHOUSE_RUNS, record)
    } catch {
      job.record = record
    }
    emit(
      job.record,
      job.record.status === 'done' ? 'done' : 'failed',
      job.record.error ?? 'Finished'
    )
    for (const resolve of waiters.get(record.id) ?? []) {
      resolve(job.record)
    }
    waiters.delete(record.id)
  }

  function fail(job: Job, message: string): void {
    settle(job, { status: 'failed', error: message })
  }

  function complete(job: Job, json: string, html: string): void {
    const report = parseLighthouseReport(json)
    if (!report) {
      fail(job, 'Lighthouse returned a report Muster could not read.')
      return
    }
    if (report.runtimeError) {
      fail(job, lighthouseRuntimeErrorMessage(report.runtimeError))
      return
    }
    const { projectId, id } = job.record
    emit(job.record, 'saving', 'Saving the report')
    try {
      const reportFile = store.writeFile(projectId, lighthouseReportFileName(id, 'json'), json)
      store.writeFile(projectId, lighthouseReportFileName(id, 'html'), html)
      settle(job, {
        status: 'done',
        scores: lighthouseScoresFromReport(report, job.record.categories),
        metrics: lighthouseMetricsFromReport(report),
        reportFile
      })
    } catch (error) {
      fail(job, error instanceof Error ? error.message : String(error))
    }
  }

  async function execute(job: Job): Promise<void> {
    const timer = setTimeout(() => {
      job.handle?.cancel()
      fail(job, lighthouseTimeoutMessage())
    }, timeoutMs)
    try {
      const { url, device, categories } = job.record
      job.handle = engine({ url, device, categories }, (phase, message) => {
        if (!job.finished) {
          emit(job.record, phase, message)
        }
      })
      const { json, html } = await job.handle.result
      if (!job.finished) {
        complete(job, json, html)
      }
    } catch (error) {
      fail(job, error instanceof Error ? error.message : String(error))
    } finally {
      clearTimeout(timer)
      current = null
      pump()
    }
  }

  function pump(): void {
    if (current) {
      return
    }
    const next = queue.shift()
    if (next) {
      current = next
      void execute(next)
    }
  }

  /** A 'running' record with no job here was left behind when Muster quit mid-run. */
  function recoverInterrupted(record: LighthouseRunRecord): LighthouseRunRecord {
    if (
      record.status !== 'running' ||
      jobsByProject.get(record.projectId)?.record.id === record.id
    ) {
      return record
    }
    const failed = {
      ...record,
      status: 'failed' as const,
      error: INTERRUPTED_MESSAGE,
      finishedAt: now()
    }
    try {
      return store.save(record.projectId, LIGHTHOUSE_RUNS, failed)
    } catch {
      return failed
    }
  }

  function start(input: LighthouseStartInput): ProjectToolDataResult<LighthouseRunRecord> {
    if (!isProjectToolDataProjectId(input?.projectId)) {
      return invalid('Unknown project.')
    }
    const url = normalizeLighthouseUrl(typeof input.url === 'string' ? input.url : '')
    if (!url) {
      return invalid('Enter a web address that starts with http:// or https://.')
    }
    if (input.device !== 'mobile' && input.device !== 'desktop') {
      return invalid('Device must be mobile or desktop.')
    }
    if (jobsByProject.has(input.projectId)) {
      return invalid('A Lighthouse test is already running for this project.')
    }
    try {
      store.list(input.projectId, LIGHTHOUSE_RUNS).forEach(recoverInterrupted)
      const record = store.save(input.projectId, LIGHTHOUSE_RUNS, {
        id: newRunId(),
        projectId: input.projectId,
        url,
        ...(typeof input.name === 'string' && input.name.trim()
          ? { name: input.name.trim().slice(0, 80) }
          : {}),
        device: input.device,
        categories: lighthouseCategoriesToRun(
          Array.isArray(input.categories) ? input.categories : []
        ),
        status: 'running',
        startedAt: now(),
        browser: 'chrome',
        scores: {},
        metrics: null,
        reportFile: null
      })
      const job: Job = { record, handle: null, finished: false }
      jobsByProject.set(record.projectId, job)
      queue.push(job)
      if (current) {
        emit(record, 'launching', 'Waiting for another Lighthouse test to finish')
      }
      pump()
      return { ok: true, value: record }
    } catch (error) {
      if (error instanceof ProjectToolDataError) {
        return { ok: false, code: error.code, message: error.message }
      }
      return {
        ok: false,
        code: 'error',
        message: error instanceof Error ? error.message : String(error)
      }
    }
  }

  function cancel(projectId: string, runId: string): void {
    const job = jobsByProject.get(projectId)
    if (!job || job.record.id !== runId) {
      return
    }
    job.handle?.cancel()
    fail(job, CANCELLED_MESSAGE)
  }

  /** Resolves with the finished or failed record; rejects for an unknown run. */
  async function wait(projectId: string, runId: string): Promise<LighthouseRunRecord> {
    const stored = store.get(projectId, LIGHTHOUSE_RUNS, runId)
    if (!stored) {
      throw new Error('No Lighthouse run with that id.')
    }
    const record = recoverInterrupted(stored)
    if (record.status !== 'running') {
      return record
    }
    return new Promise((resolve) => {
      waiters.set(runId, [...(waiters.get(runId) ?? []), resolve])
    })
  }

  function cancelAll(): void {
    // Copied first: fail() removes each job from the map.
    for (const job of Array.from(jobsByProject.values())) {
      job.handle?.cancel()
      fail(job, CANCELLED_MESSAGE)
    }
  }

  return { start, cancel, wait, cancelAll, recoverInterrupted }
}
