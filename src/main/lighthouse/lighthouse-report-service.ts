// Answers overview, audit and report-file requests from the stored report, which never leaves the main process.
import { existsSync } from 'node:fs'
import type { LighthouseReportFormat } from '../../shared/lighthouse-api-types'
import { buildLighthouseOverview } from '../../shared/lighthouse-insights'
import type {
  LighthouseAuditDetail,
  LighthouseOverview
} from '../../shared/lighthouse-overview-types'
import { lighthouseAuditDetail } from '../../shared/lighthouse-report-audits'
import {
  parseLighthouseReport,
  type LighthouseReportJson
} from '../../shared/lighthouse-report-json'
import { findPreviousLighthouseRun } from '../../shared/lighthouse-report-metrics'
import type { LighthouseRunRecord } from '../../shared/lighthouse-types'
import type { ProjectToolDataResult } from '../../shared/project-tool-data-types'
import type { ProjectToolDataStore } from '../project-tool-data/project-tool-data-store'
import { LIGHTHOUSE_RUNS, lighthouseReportFileName } from './lighthouse-runner'

type ReportStore = Pick<ProjectToolDataStore, 'get' | 'list' | 'readFile' | 'filePath'>

type Loaded = { run: LighthouseRunRecord; report: LighthouseReportJson }

// Agents often read several audits in a row; keeping the last reports saves re-parsing megabytes.
const CACHE_SIZE = 3

export type LighthouseReportService = ReturnType<typeof createLighthouseReportService>

export function createLighthouseReportService(
  store: ReportStore,
  recoverInterrupted: (record: LighthouseRunRecord) => LighthouseRunRecord = (record) => record
) {
  const cache = new Map<string, LighthouseReportJson>()

  function finishedRun(
    projectId: string,
    runId: string
  ): ProjectToolDataResult<LighthouseRunRecord> {
    const stored = store.get(projectId, LIGHTHOUSE_RUNS, runId)
    if (!stored) {
      return { ok: false, code: 'not_found', message: 'No Lighthouse run with that id.' }
    }
    const run = recoverInterrupted(stored)
    if (run.status === 'running') {
      return { ok: false, code: 'invalid', message: 'This Lighthouse test is still running.' }
    }
    if (run.status === 'failed' || !run.reportFile) {
      return {
        ok: false,
        code: 'invalid',
        message: run.error ?? 'This Lighthouse test did not finish.'
      }
    }
    return { ok: true, value: run }
  }

  function load(projectId: string, runId: string): ProjectToolDataResult<Loaded> {
    const found = finishedRun(projectId, runId)
    if (!found.ok) {
      return found
    }
    const run = found.value
    const key = `${projectId}\n${runId}`
    let report = cache.get(key) ?? null
    if (!report) {
      const json = run.reportFile ? store.readFile(projectId, run.reportFile) : null
      report = json ? parseLighthouseReport(json) : null
      if (!report) {
        return { ok: false, code: 'not_found', message: 'The stored report is missing or damaged.' }
      }
      cache.set(key, report)
      if (cache.size > CACHE_SIZE) {
        cache.delete(cache.keys().next().value as string)
      }
    }
    return { ok: true, value: { run, report } }
  }

  function overview(projectId: string, runId: string): ProjectToolDataResult<LighthouseOverview> {
    const loaded = load(projectId, runId)
    if (!loaded.ok) {
      return loaded
    }
    const { run, report } = loaded.value
    const previous = findPreviousLighthouseRun(store.list(projectId, LIGHTHOUSE_RUNS), run)
    return { ok: true, value: buildLighthouseOverview(run, report, previous) }
  }

  function audit(
    projectId: string,
    runId: string,
    auditId: string
  ): ProjectToolDataResult<LighthouseAuditDetail> {
    const loaded = load(projectId, runId)
    if (!loaded.ok) {
      return loaded
    }
    const detail = lighthouseAuditDetail(loaded.value.report, auditId)
    return detail
      ? { ok: true, value: detail }
      : { ok: false, code: 'not_found', message: `This report has no audit called "${auditId}".` }
  }

  function reportPath(
    projectId: string,
    runId: string,
    format: LighthouseReportFormat
  ): ProjectToolDataResult<string> {
    const found = finishedRun(projectId, runId)
    if (!found.ok) {
      return found
    }
    const path = store.filePath(projectId, lighthouseReportFileName(runId, format))
    return existsSync(path)
      ? { ok: true, value: path }
      : { ok: false, code: 'not_found', message: 'The stored report file is missing.' }
  }

  /** Both stored report files, for copying into a workspace. */
  function reportFiles(
    projectId: string,
    runId: string
  ): ProjectToolDataResult<{ name: string; content: string }[]> {
    const found = finishedRun(projectId, runId)
    if (!found.ok) {
      return found
    }
    const files = (['json', 'html'] as const).map((format) => {
      const name = lighthouseReportFileName(runId, format)
      return { name, content: store.readFile(projectId, name) }
    })
    if (files.some((file) => file.content === null)) {
      return { ok: false, code: 'not_found', message: 'The stored report files are missing.' }
    }
    return { ok: true, value: files as { name: string; content: string }[] }
  }

  return { overview, audit, reportPath, reportFiles }
}
