// IPC for Requests and Lighthouse records; every window hears changes so agent edits show live.
import { BrowserWindow, ipcMain } from 'electron'
import {
  isProjectToolDataCollection,
  type ProjectToolDataChange,
  type ProjectToolDataCollection,
  type ProjectToolDataInput,
  type ProjectToolDataResult
} from '../../shared/project-tool-data-types'
import { projectToolData } from '../project-tool-data/project-tool-data'
import {
  isProjectToolDataRecordId,
  ProjectToolDataError
} from '../project-tool-data/project-tool-data-store'

export const PROJECT_TOOL_DATA_CHANGED_CHANNEL = 'projectToolData:changed'

const CHANNELS = [
  'projectToolData:list',
  'projectToolData:get',
  'projectToolData:save',
  'projectToolData:delete',
  'projectToolData:readFile'
] as const

function collection(value: unknown): ProjectToolDataCollection {
  if (!isProjectToolDataCollection(value)) {
    throw new ProjectToolDataError('invalid', 'Unknown collection.')
  }
  return value
}

function recordId(value: unknown): string {
  if (!isProjectToolDataRecordId(value)) {
    throw new ProjectToolDataError('invalid', 'A record id is required.')
  }
  return value
}

function text(value: unknown, name: string): string {
  if (typeof value !== 'string') {
    throw new ProjectToolDataError('invalid', `${name} must be text.`)
  }
  return value
}

function record(value: unknown): ProjectToolDataInput<ProjectToolDataCollection> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new ProjectToolDataError('invalid', 'A record must be an object.')
  }
  return value as ProjectToolDataInput<ProjectToolDataCollection>
}

function guarded<T>(run: () => T): ProjectToolDataResult<T> {
  try {
    return { ok: true, value: run() }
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

function sendToAllWindows(change: ProjectToolDataChange): void {
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed()) {
      window.webContents.send(PROJECT_TOOL_DATA_CHANGED_CHANNEL, change)
    }
  }
}

let stopForwarding: (() => void) | null = null

export function registerProjectToolDataHandlers(): void {
  for (const channel of CHANNELS) {
    ipcMain.removeHandler(channel)
  }
  const data = projectToolData
  ipcMain.handle('projectToolData:list', (_e, projectId: unknown, name: unknown) =>
    guarded(() => data().list(text(projectId, 'projectId'), collection(name)))
  )
  ipcMain.handle('projectToolData:get', (_e, projectId: unknown, name: unknown, id: unknown) =>
    guarded(() => data().get(text(projectId, 'projectId'), collection(name), recordId(id)))
  )
  ipcMain.handle('projectToolData:save', (_e, projectId: unknown, name: unknown, input: unknown) =>
    guarded(() => data().save(text(projectId, 'projectId'), collection(name), record(input)))
  )
  ipcMain.handle('projectToolData:delete', (_e, projectId: unknown, name: unknown, id: unknown) =>
    guarded(() => data().remove(text(projectId, 'projectId'), collection(name), recordId(id)))
  )
  ipcMain.handle('projectToolData:readFile', (_e, projectId: unknown, fileName: unknown) =>
    guarded(() => data().readFile(text(projectId, 'projectId'), text(fileName, 'fileName')))
  )
  stopForwarding?.()
  stopForwarding = data().onChanged(sendToAllWindows)
}
