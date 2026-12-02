// Renderer API for Lighthouse runs; records and notes go through window.api.projectToolData.
import type { ProjectToolDataResult } from './project-tool-data-types'
import type { LighthouseAuditDetail, LighthouseOverview } from './lighthouse-overview-types'
import type { LighthouseRunOptions, LighthouseRunRecord } from './lighthouse-types'

export const LIGHTHOUSE_IPC = {
  start: 'lighthouse:start',
  cancel: 'lighthouse:cancel',
  overview: 'lighthouse:overview',
  audit: 'lighthouse:audit',
  reportPath: 'lighthouse:reportPath',
  saveReportToProject: 'lighthouse:saveReportToProject',
  progress: 'lighthouse:progress'
} as const

export type LighthouseStartInput = LighthouseRunOptions & { projectId: string }

export type LighthouseProgressPhase =
  | 'launching'
  | 'loading'
  | 'auditing'
  | 'saving'
  | 'done'
  | 'failed'

export type LighthouseProgressEvent = {
  projectId: string
  runId: string
  phase: LighthouseProgressPhase
  message: string
}

export type LighthouseReportFormat = 'json' | 'html'

export type LighthouseApi = {
  /** Saves a 'running' record and returns it at once; the run finishes in the background. */
  start: (input: LighthouseStartInput) => Promise<ProjectToolDataResult<LighthouseRunRecord>>
  cancel: (projectId: string, runId: string) => Promise<void>
  overview: (projectId: string, runId: string) => Promise<ProjectToolDataResult<LighthouseOverview>>
  audit: (
    projectId: string,
    runId: string,
    auditId: string
  ) => Promise<ProjectToolDataResult<LighthouseAuditDetail>>
  /** Absolute path of the stored report, for opening in a browser tab. */
  reportPath: (
    projectId: string,
    runId: string,
    format: LighthouseReportFormat
  ) => Promise<ProjectToolDataResult<string>>
  /** Copies the JSON and HTML reports into a folder in the workspace; returns the written paths. */
  saveReportToProject: (
    projectId: string,
    runId: string,
    worktreeId: string
  ) => Promise<ProjectToolDataResult<string[]>>
  onProgress: (callback: (event: LighthouseProgressEvent) => void) => () => void
}
