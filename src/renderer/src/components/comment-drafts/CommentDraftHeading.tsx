// A draft's task title, number, age and author line; shared by the list rows and the stack's top card.
import { Bot, SquareTerminal } from 'lucide-react'
import type React from 'react'
import { translate } from '@/i18n/i18n'
import type {
  BotsCommentDraft,
  BotsCommentDraftTask
} from '../../../../shared/bots-comment-draft-types'
import { activeCollabStamp } from '../activecollab-task-timestamps'
import { commentDraftAgentFolder, commentDraftAuthorLabel } from './comment-draft-author'

export function commentDraftTitle(
  draft: BotsCommentDraft,
  task: BotsCommentDraftTask | undefined
): string {
  return (
    task?.title ??
    translate('auto.components.bots.commentDrafts.taskFallback', 'Task #{{value0}}', {
      value0: String(draft.taskId)
    })
  )
}

export function CommentDraftHeading({
  draft,
  task
}: {
  draft: BotsCommentDraft
  task: BotsCommentDraftTask | undefined
}): React.JSX.Element {
  const title = commentDraftTitle(draft, task)
  const age = activeCollabStamp(draft.queuedAt, 'relative')
  const AuthorIcon = draft.agentSource ? SquareTerminal : Bot
  const folder = commentDraftAgentFolder(draft)
  return (
    <>
      <span className="flex w-full min-w-0 items-baseline gap-2">
        <span
          className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground"
          title={title}
        >
          {title}
          {task?.taskNumber ? (
            <span className="ml-1.5 text-xs font-normal text-chat-ink-tertiary tabular-nums">
              #{task.taskNumber}
            </span>
          ) : null}
        </span>
        {age ? (
          <time dateTime={age.iso} className="shrink-0 text-[11px] text-chat-ink-tertiary">
            {age.label}
          </time>
        ) : null}
      </span>
      <span className="flex min-w-0 items-center gap-1 text-xs text-chat-ink-tertiary">
        <AuthorIcon aria-hidden className="size-3 shrink-0" />
        <span className="truncate">
          {[commentDraftAuthorLabel(draft), folder ?? task?.projectName]
            .filter(Boolean)
            .join(' · ')}
        </span>
      </span>
    </>
  )
}
