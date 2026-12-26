// Turns a waiting task draft into an ActiveCollab task: the Create button and the release queue both end here.
import type { ActiveCollabTask } from '../../shared/activecollab-types'
import type { TaskDraft, TaskDraftResult } from '../../shared/task-draft-types'
import { uploadDraftFiles } from '../activecollab/draft-attachment-upload'
import { acCreateTask } from '../ipc/activecollab-task-write-operations'
import { taskDrafts } from './task-drafts'

export type CreatedTaskDraft = { draft: TaskDraft; task: ActiveCollabTask }

// ActiveCollab refuses overlapping task creates, so Create, Create all and the release queue take turns.
const MAYBE_CREATED =
  'ActiveCollab did not answer, so this task may have been created. Check the project before you create it again.'

let tail: Promise<unknown> = Promise.resolve()

export function createTaskFromDraft(id: string): Promise<TaskDraftResult<CreatedTaskDraft>> {
  const run = tail.then(() => createNow(id))
  tail = run.catch(() => undefined)
  return run
}

async function createNow(id: string): Promise<TaskDraftResult<CreatedTaskDraft>> {
  const store = taskDrafts()
  const draft = store.get(id)
  if (!draft || draft.status !== 'waiting') {
    return {
      ok: false,
      reason: 'gone',
      message: 'This task draft was already created or discarded.'
    }
  }
  const uploaded = await uploadDraftFiles(draft.attachments, (fileId) =>
    store.attachmentBytes(draft.id, fileId)
  )
  if (!uploaded.ok) {
    return { ok: false, reason: 'error', message: uploaded.message }
  }
  const created = await acCreateTask({
    projectId: draft.projectId,
    taskListId: draft.taskListId,
    attachmentCodes: uploaded.codes,
    update: {
      name: draft.name,
      bodyHtml: draft.bodyHtml,
      assigneeId: draft.assigneeId,
      labelNames: draft.labelNames,
      startOn: draft.startOn,
      dueOn: draft.dueOn,
      isHiddenFromClients: draft.hiddenFromClients
    }
  })
  if (!created.ok) {
    // Only a request that was never sent is safe for the queue to retry.
    if (created.kind === 'not-configured' || created.neverSent) {
      return { ok: false, reason: 'unavailable', message: created.error }
    }
    return created.kind === 'network'
      ? { ok: false, reason: 'maybe-created', message: MAYBE_CREATED }
      : { ok: false, reason: 'create-failed', failure: created }
  }
  if (!created.value) {
    return { ok: false, reason: 'error', message: 'ActiveCollab did not return the new task.' }
  }
  let closed: TaskDraftResult<TaskDraft>
  try {
    closed = store.markCreated(id, created.value.id)
  } catch (error) {
    // Why: a throw makes the queue retry, and the task already exists.
    const detail = error instanceof Error ? error.message : String(error)
    return {
      ok: false,
      reason: 'error',
      message: `The task was created, but its draft could not be closed: ${detail}`
    }
  }
  return closed.ok ? { ok: true, value: { draft: closed.value, task: created.value } } : closed
}
