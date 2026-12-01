// Renderer access to task drafts: list, edit, discard, undo, create now or queue for a timed release.
import { BrowserWindow, ipcMain } from 'electron'
import { pickReleaseJitterMs, readTaskDraftRelease } from '../../shared/comment-draft-release'
import type { CommentDraftReleaseSettings } from '../../shared/comment-draft-release'
import type { TaskDraft, TaskDraftFields, TaskDraftResult } from '../../shared/task-draft-types'
import { createTaskFromDraft, type CreatedTaskDraft } from '../task-drafts/task-draft-create'
import { taskDrafts } from '../task-drafts/task-drafts'
import { positiveId, taskUpdate } from './activecollab-argument-validation'
import { draftId, positiveInt } from './bots-comment-drafts'
import { draftReleaseQueue, previewLine, queuedCommentDraftIds } from './comment-draft-release-ipc'

type GetSettings = () => { taskDraftRelease?: Partial<CommentDraftReleaseSettings> }

let stopForwarding: (() => void) | null = null

// Bad renderer input answers as a result instead of rejecting the invoke.
async function guarded<T>(
  call: () => TaskDraftResult<T> | Promise<TaskDraftResult<T>>
): Promise<TaskDraftResult<T>> {
  try {
    return await call()
  } catch (error) {
    return {
      ok: false,
      reason: 'error',
      message: error instanceof Error ? error.message : String(error)
    }
  }
}

/** Validated with the same rules acCreateTask applies, so a saved draft can always be created. */
export function draftFields(value: unknown): Partial<TaskDraftFields> {
  const input = (value ?? {}) as Record<string, unknown>
  const checked = taskUpdate({
    name: input.name,
    bodyHtml: input.bodyHtml,
    assigneeId: input.assigneeId,
    labelNames: input.labelNames,
    startOn: input.startOn,
    dueOn: input.dueOn,
    isHiddenFromClients: input.hiddenFromClients
  })
  const fields: Partial<TaskDraftFields> = {
    name: checked.name,
    bodyHtml: checked.bodyHtml,
    assigneeId: checked.assigneeId,
    labelNames: checked.labelNames,
    startOn: checked.startOn,
    dueOn: checked.dueOn,
    hiddenFromClients: checked.isHiddenFromClients,
    taskListId:
      input.taskListId === undefined || input.taskListId === null
        ? (input.taskListId as null | undefined)
        : positiveId(input.taskListId, 'taskListId')
  }
  return Object.fromEntries(
    Object.entries(fields).filter(([, v]) => v !== undefined)
  ) as Partial<TaskDraftFields>
}

/** Saves unsaved edits first, so what goes out is what the user was looking at. */
function saveEdit(id: string, edit: unknown): TaskDraftResult<TaskDraft> {
  if (edit === undefined) {
    const draft = taskDrafts().get(id)
    return draft && draft.status === 'waiting'
      ? { ok: true, value: draft }
      : { ok: false, reason: 'gone', message: 'This task draft was already created or discarded.' }
  }
  const input = (edit ?? {}) as Record<string, unknown>
  return taskDrafts().update({
    id,
    baseVersion: positiveInt(input.baseVersion, 'baseVersion'),
    fields: draftFields(input.fields)
  })
}

export function registerTaskDraftHandlers(getSettings?: GetSettings): void {
  ipcMain.removeHandler('taskDrafts:list')
  ipcMain.handle(
    'taskDrafts:list',
    (_event, status: unknown): Promise<TaskDraftResult<TaskDraft[]>> =>
      guarded(() => {
        const queued = queuedCommentDraftIds()
        const drafts = taskDrafts().list(status === 'all' ? 'all' : 'waiting')
        return { ok: true, value: drafts.filter((d) => !queued.has(d.id)) }
      })
  )
  ipcMain.removeHandler('taskDrafts:update')
  ipcMain.handle('taskDrafts:update', (_event, args: unknown) =>
    guarded(() => {
      const input = (args ?? {}) as Record<string, unknown>
      return saveEdit(draftId(input.id), { baseVersion: input.baseVersion, fields: input.fields })
    })
  )
  ipcMain.removeHandler('taskDrafts:discard')
  ipcMain.handle('taskDrafts:discard', (_event, id: unknown) =>
    guarded(() => taskDrafts().discard(draftId(id)))
  )
  ipcMain.removeHandler('taskDrafts:undo')
  ipcMain.handle('taskDrafts:undo', (_event, id: unknown) =>
    guarded(() => taskDrafts().undo(draftId(id)))
  )
  ipcMain.removeHandler('taskDrafts:create')
  ipcMain.handle(
    'taskDrafts:create',
    (_event, args: unknown): Promise<TaskDraftResult<CreatedTaskDraft>> =>
      guarded(async () => {
        const input = (args ?? {}) as Record<string, unknown>
        const id = draftId(input.id)
        const saved = saveEdit(id, input.edit)
        return saved.ok ? createTaskFromDraft(id) : saved
      })
  )
  ipcMain.removeHandler('taskDrafts:queue')
  ipcMain.handle('taskDrafts:queue', (_event, args: unknown) =>
    guarded<TaskDraft>(() => {
      const input = (args ?? {}) as Record<string, unknown>
      const id = draftId(input.id)
      const settings = readTaskDraftRelease(getSettings?.())
      const queue = draftReleaseQueue()
      if (settings.mode === 'instant' || !queue) {
        return { ok: false, reason: 'error', message: 'Timed release is off.' }
      }
      const saved = saveEdit(id, input.edit)
      if (!saved.ok) {
        return saved
      }
      queue.enqueue({
        draftId: id,
        kind: 'task',
        version: saved.value.version,
        projectId: saved.value.projectId,
        taskId: 0,
        preview: previewLine(saved.value.name),
        spacing: settings.mode,
        minutes: settings.minutes,
        jitterMs: pickReleaseJitterMs(settings.variance),
        actionedAt: Date.now()
      })
      return saved
    })
  )

  stopForwarding?.()
  stopForwarding = taskDrafts().onChanged(() => {
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.isDestroyed()) {
        window.webContents.send('taskDrafts:changed')
      }
    }
  })
}
