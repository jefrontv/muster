// The release queue's send for a task draft: the same version check as comments, then create.
import type {
  CommentDraftReleaseOutcome,
  QueuedCommentDraft
} from '../../shared/comment-draft-release'
import type { CommentDraftReleaseRetry } from '../comment-drafts/comment-draft-release-queue'
import { createTaskFromDraft } from './task-draft-create'
import { taskDrafts } from './task-drafts'

export async function releaseTaskEntry(
  entry: QueuedCommentDraft
): Promise<CommentDraftReleaseOutcome | CommentDraftReleaseRetry> {
  const draft = taskDrafts().get(entry.draftId)
  if (!draft || draft.status !== 'waiting') {
    return { entry, status: 'gone' }
  }
  if (draft.version !== entry.version) {
    return { entry, status: 'changed' }
  }
  const result = await createTaskFromDraft(entry.draftId)
  if (result.ok) {
    return {
      entry,
      status: 'posted',
      createdTaskId: result.value.task.id,
      createdTaskNumber: result.value.task.taskNumber
    }
  }
  switch (result.reason) {
    case 'unavailable':
      return { status: 'retry', reason: result.message }
    case 'gone':
      return { entry, status: 'gone' }
    case 'create-failed':
      return {
        entry,
        status: 'failed',
        failure: { ok: false, reason: 'post-failed', failure: result.failure }
      }
    case 'maybe-created':
    case 'conflict':
    case 'error':
      return {
        entry,
        status: 'failed',
        failure: { ok: false, reason: 'error', message: result.message }
      }
  }
}
