// Toasts for task drafts: created (now or by a timed release) and sent back to drafts.
import { translate } from '@/i18n/i18n'
import type { CommentDraftReleaseOutcome } from '../../../../shared/comment-draft-release'
import { describeBotsCommentDraftFailure } from '../bots/bots-comment-draft-failure-message'
import { showDraftToast } from '../comment-drafts/comment-draft-toasts'
import { openCreatedTask, openTaskDraftsTab } from './task-draft-navigation'

export function showTaskCreated(args: {
  name: string
  projectId: number
  taskId: number
  taskNumber?: number
}): void {
  showDraftToast({
    tone: 'success',
    eyebrow: translate('auto.components.taskDrafts.created', 'Task created'),
    title: args.name,
    meta: args.taskNumber ? `#${args.taskNumber}` : undefined,
    primaryLabel: translate('auto.components.taskDrafts.openTask', 'Open task'),
    onPrimary: () => openCreatedTask(args.projectId, args.taskId)
  })
}

export function showTaskReleaseOutcome(outcome: CommentDraftReleaseOutcome): void {
  const { entry } = outcome
  if (outcome.status === 'posted') {
    if (outcome.createdTaskId) {
      showTaskCreated({
        name: entry.preview,
        projectId: entry.projectId,
        taskId: outcome.createdTaskId,
        taskNumber: outcome.createdTaskNumber
      })
    }
    return
  }
  const openDrafts = {
    primaryLabel: translate('auto.components.commentDrafts.released.openDrafts', 'Open drafts'),
    onPrimary: () => openTaskDraftsTab(entry.draftId)
  }
  if (outcome.status === 'changed') {
    showDraftToast({
      tone: 'attention',
      eyebrow: translate(
        'auto.components.commentDrafts.released.changed',
        'Changed since you queued it, back in drafts'
      ),
      title: entry.preview,
      ...openDrafts
    })
    return
  }
  if (outcome.status === 'gone') {
    showDraftToast({
      tone: 'attention',
      eyebrow: translate(
        'auto.components.taskDrafts.gone',
        'Not created: already created or discarded'
      ),
      title: entry.preview
    })
    return
  }
  showDraftToast({
    tone: 'danger',
    eyebrow: describeBotsCommentDraftFailure(outcome.failure),
    title: entry.preview,
    meta: translate('auto.components.commentDrafts.released.backInDrafts', 'Back in drafts'),
    ...openDrafts
  })
}
