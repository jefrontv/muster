// Comment drafts in the shared inbox list.
import type React from 'react'
import type {
  BotsCommentDraft,
  BotsCommentDraftTask
} from '../../../../shared/bots-comment-draft-types'
import { BotsCommentDraftCard } from '../bots/BotsCommentDraftCard'
import { CommentDraftHeading } from './CommentDraftHeading'
import { DraftList } from './DraftList'

export function CommentDraftList({
  drafts,
  tasks
}: {
  drafts: BotsCommentDraft[]
  tasks: Record<number, BotsCommentDraftTask>
}): React.JSX.Element {
  return (
    <DraftList
      drafts={drafts}
      heading={(draft) => <CommentDraftHeading draft={draft} task={tasks[draft.taskId]} />}
      body={(draft, open, onToggle) => (
        <BotsCommentDraftCard
          draft={draft}
          task={tasks[draft.taskId]}
          bare
          expanded={open}
          onExpand={onToggle}
        />
      )}
    />
  )
}
