// Comment drafts in the shared deck.
import type React from 'react'
import type {
  BotsCommentDraft,
  BotsCommentDraftTask
} from '../../../../shared/bots-comment-draft-types'
import { BotsCommentDraftCard } from '../bots/BotsCommentDraftCard'
import { CommentDraftHeading, commentDraftTitle } from './CommentDraftHeading'
import { DraftsStack } from './DraftsStack'

export function CommentDraftsStack({
  drafts,
  tasks
}: {
  drafts: BotsCommentDraft[]
  tasks: Record<number, BotsCommentDraftTask>
}): React.JSX.Element | null {
  return (
    <DraftsStack
      drafts={drafts}
      titleOf={(draft) => commentDraftTitle(draft, tasks[draft.taskId])}
      heading={(draft) => <CommentDraftHeading draft={draft} task={tasks[draft.taskId]} />}
      card={(draft) => (
        <BotsCommentDraftCard
          draft={draft}
          task={tasks[draft.taskId]}
          bare
          expanded
          stickyActions
        />
      )}
    />
  )
}
