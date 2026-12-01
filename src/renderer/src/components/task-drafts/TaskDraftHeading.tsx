// A task draft's name, age and who drafted it; shared by the list rows and the stack's top card.
import { Bot, SquareTerminal } from 'lucide-react'
import type React from 'react'
import { translate } from '@/i18n/i18n'
import { taskDraftSourceName, type TaskDraft } from '../../../../shared/task-draft-types'
import { activeCollabStamp } from '../activecollab-task-timestamps'

export function taskDraftTitle(draft: TaskDraft): string {
  return draft.name.trim() || translate('auto.components.taskDrafts.untitled', 'Untitled task')
}

export function TaskDraftHeading({ draft }: { draft: TaskDraft }): React.JSX.Element {
  const title = taskDraftTitle(draft)
  const age = activeCollabStamp(draft.queuedAt, 'relative')
  const AuthorIcon = draft.source.kind === 'agent' ? SquareTerminal : Bot
  return (
    <>
      <span className="flex w-full min-w-0 items-baseline gap-2">
        <span
          className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground"
          title={title}
        >
          {title}
          {draft.number ? (
            <span className="ml-1.5 text-xs font-normal text-chat-ink-tertiary tabular-nums">
              {translate('auto.components.taskDrafts.draftNumber', 'Draft {{value0}}', {
                value0: draft.number
              })}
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
        <span className="truncate">{taskDraftSourceName(draft.source)}</span>
      </span>
    </>
  )
}
