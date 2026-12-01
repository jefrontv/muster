// Create now or hand to the timed release, then say what happened.
import { translate } from '@/i18n/i18n'
import type { TaskDraft, TaskDraftFields } from '../../../../shared/task-draft-types'
import { showDraftToast } from '../comment-drafts/comment-draft-toasts'
import { currentCommentDraftRelease } from '../comment-drafts/use-comment-draft-release-settings'
import { taskDraftFailureMessage } from './task-draft-failure'
import { showTaskCreated } from './task-draft-toasts'

export type TaskDraftEditArgs = { baseVersion: number; fields: Partial<TaskDraftFields> }

export async function createTaskDraft(
  draft: TaskDraft,
  edit?: TaskDraftEditArgs
): Promise<boolean> {
  if (currentCommentDraftRelease('task').mode !== 'instant') {
    const queued = await window.api.taskDrafts.queue({ id: draft.id, edit })
    if (!queued.ok) {
      showDraftToast({
        tone: 'danger',
        eyebrow: translate('auto.components.taskDrafts.queueFailed', 'Could not queue the task'),
        title: draft.name,
        meta: taskDraftFailureMessage(queued)
      })
    }
    return queued.ok
  }
  const created = await window.api.taskDrafts.create({ id: draft.id, edit })
  if (!created.ok) {
    showDraftToast({
      tone: 'danger',
      eyebrow: translate('auto.components.taskDrafts.createFailed', 'Could not create the task'),
      title: draft.name,
      meta: taskDraftFailureMessage(created)
    })
    return false
  }
  showTaskCreated({
    name: created.value.task.name,
    projectId: created.value.task.projectId,
    taskId: created.value.task.id,
    taskNumber: created.value.task.taskNumber
  })
  return true
}
