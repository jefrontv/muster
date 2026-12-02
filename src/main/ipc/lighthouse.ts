// IPC and agent-tool entry points for Lighthouse runs; progress goes to every window.
import { app, BrowserWindow, ipcMain } from 'electron'
import {
  LIGHTHOUSE_IPC,
  type LighthouseProgressEvent,
  type LighthouseStartInput
} from '../../shared/lighthouse-api-types'
import type { ProjectToolDataResult } from '../../shared/project-tool-data-types'
import type { Store } from '../persistence'
import { runLighthouseInUtilityProcess } from '../lighthouse/lighthouse-engine'
import {
  createLighthouseReportService,
  type LighthouseReportService
} from '../lighthouse/lighthouse-report-service'
import { createLighthouseRunner, type LighthouseRunner } from '../lighthouse/lighthouse-runner'
import {
  lighthouseWorkspaceTarget,
  writeLighthouseReportsToWorkspace
} from '../lighthouse/lighthouse-workspace-report'
import { projectToolData } from '../project-tool-data/project-tool-data'
import { ProjectToolDataError } from '../project-tool-data/project-tool-data-store'
import { registerProjectToolServices } from '../project-tool-data/project-tool-services'
import { requireSshFilesystemProvider } from '../providers/ssh-filesystem-dispatch'

type WorkspaceStore = Pick<Store, 'getRepo' | 'getFolderWorkspace'>

let services: { runner: LighthouseRunner; reports: LighthouseReportService } | null = null

function sendProgress(event: LighthouseProgressEvent): void {
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed()) {
      window.webContents.send(LIGHTHOUSE_IPC.progress, event)
    }
  }
}

function lighthouse(): { runner: LighthouseRunner; reports: LighthouseReportService } {
  if (!services) {
    const runner = createLighthouseRunner({
      store: projectToolData(),
      engine: runLighthouseInUtilityProcess,
      emitProgress: sendProgress
    })
    services = {
      runner,
      reports: createLighthouseReportService(projectToolData(), runner.recoverInterrupted)
    }
  }
  return services
}

async function guarded<T>(
  run: () => ProjectToolDataResult<T> | Promise<ProjectToolDataResult<T>>
): Promise<ProjectToolDataResult<T>> {
  try {
    return await run()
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

function text(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

async function saveReportToProject(
  store: WorkspaceStore,
  projectId: string,
  runId: string,
  worktreeId: string
): Promise<ProjectToolDataResult<string[]>> {
  const target = lighthouseWorkspaceTarget(worktreeId, store)
  if (!target) {
    return { ok: false, code: 'not_found', message: 'That workspace is not open in Muster.' }
  }
  const files = lighthouse().reports.reportFiles(projectId, runId)
  if (!files.ok) {
    return files
  }
  const paths = await writeLighthouseReportsToWorkspace(
    target,
    files.value,
    requireSshFilesystemProvider
  )
  return { ok: true, value: paths }
}

const CHANNELS = Object.values(LIGHTHOUSE_IPC).filter(
  (channel) => channel !== LIGHTHOUSE_IPC.progress
)
let quitHookAdded = false

export function registerLighthouseHandlers(store: WorkspaceStore): void {
  for (const channel of CHANNELS) {
    ipcMain.removeHandler(channel)
  }
  ipcMain.handle(LIGHTHOUSE_IPC.start, (_e, input: LighthouseStartInput) =>
    guarded(() => lighthouse().runner.start(input))
  )
  ipcMain.handle(LIGHTHOUSE_IPC.cancel, (_e, projectId: unknown, runId: unknown) => {
    lighthouse().runner.cancel(text(projectId), text(runId))
  })
  ipcMain.handle(LIGHTHOUSE_IPC.overview, (_e, projectId: unknown, runId: unknown) =>
    guarded(() => lighthouse().reports.overview(text(projectId), text(runId)))
  )
  ipcMain.handle(LIGHTHOUSE_IPC.audit, (_e, projectId: unknown, runId: unknown, auditId: unknown) =>
    guarded(() => lighthouse().reports.audit(text(projectId), text(runId), text(auditId)))
  )
  ipcMain.handle(
    LIGHTHOUSE_IPC.reportPath,
    (_e, projectId: unknown, runId: unknown, format: unknown) =>
      guarded(() =>
        lighthouse().reports.reportPath(
          text(projectId),
          text(runId),
          format === 'html' ? 'html' : 'json'
        )
      )
  )
  ipcMain.handle(
    LIGHTHOUSE_IPC.saveReportToProject,
    (_e, projectId: unknown, runId: unknown, worktreeId: unknown) =>
      guarded(() => saveReportToProject(store, text(projectId), text(runId), text(worktreeId)))
  )
  registerProjectToolServices({
    startLighthouseRun: (input) => guarded(() => lighthouse().runner.start(input)),
    waitForLighthouseRun: (projectId, runId) => lighthouse().runner.wait(projectId, runId),
    lighthouseOverview: (projectId, runId) =>
      guarded(() => lighthouse().reports.overview(projectId, runId)),
    lighthouseAudit: (projectId, runId, auditId) =>
      guarded(() => lighthouse().reports.audit(projectId, runId, auditId))
  })
  if (!quitHookAdded) {
    quitHookAdded = true
    // Chrome is a separate process; without this a test running at quit leaves it behind.
    app.on('will-quit', () => services?.runner.cancelAll())
  }
}
