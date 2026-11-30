// Quick filter for the comment drafts panel: every word must appear in the task, project or comment.
import type {
  BotsCommentDraft,
  BotsCommentDraftTask
} from '../../../../shared/bots-comment-draft-types'
import { commentDraftTitle } from './CommentDraftHeading'

export function filterCommentDrafts(
  drafts: BotsCommentDraft[],
  tasks: Record<number, BotsCommentDraftTask>,
  query: string
): BotsCommentDraft[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) {
    return drafts
  }
  return drafts.filter((draft) => {
    const task = tasks[draft.taskId]
    const haystack = [
      commentDraftTitle(draft, task),
      task?.projectName,
      task?.taskNumber == null ? null : `#${task.taskNumber}`,
      `#${draft.taskId}`,
      draft.botName,
      draft.bodyText
    ]
      .filter(Boolean)
      .join('\n')
      .toLowerCase()
    return words.every((word) => haystack.includes(word))
  })
}
