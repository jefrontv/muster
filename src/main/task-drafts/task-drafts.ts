// The app's task drafts store, shared by the MCP bridge, the IPC handlers and the release queue.
import { app } from 'electron'
import { getCanonicalUserDataPath } from '../persistence'
import { acListProjectTasks } from '../ipc/activecollab-read-operations'
import { createTaskDraftStore, type TaskDraftStore } from './task-draft-store'
import type { TaskListLookup } from './task-draft-tool-ops'

let store: TaskDraftStore | null = null

export function taskDrafts(): TaskDraftStore {
  store ??= createTaskDraftStore({
    dataDir: getCanonicalUserDataPath(),
    downloadsDir: app.getPath('downloads')
  })
  return store
}

export const findTaskList: TaskListLookup = async (projectId, name) => {
  const result = await acListProjectTasks({ projectId })
  if (!result.ok) {
    throw new Error(`Could not read the project's task lists: ${result.error}`)
  }
  const wanted = name.toLowerCase()
  const hit = result.value.taskLists.find((list) => list.name.trim().toLowerCase() === wanted)
  return hit ? { id: hit.id } : { names: result.value.taskLists.map((list) => list.name) }
}
