// One task draft: what the task will be, and Create, Edit, Undo and Discard.
import { CalendarDays, EyeOff, ListTree, Paperclip, UserRound } from 'lucide-react'
import type React from 'react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { translate } from '@/i18n/i18n'
import { cn } from '@/lib/utils'
import type { TaskDraft } from '../../../../shared/task-draft-types'
import { formatActiveCollabScheduleLabel } from '../activecollab-task-schedule'
import { ActiveCollabLabelChip } from '../activecollab-task-label-editor'
import { BotsCommentDraftBody } from '../bots/BotsCommentDraftBody'
import { showDraftToast } from '../comment-drafts/comment-draft-toasts'
import { taskDraftFailureMessage } from './task-draft-failure'
import { useTaskDraftLists } from './task-draft-lists'
import { useActiveCollabUserName } from './task-draft-people'
import { TaskDraftCreateButton } from './TaskDraftCreateButton'
import { TaskDraftEditor } from './TaskDraftEditor'

function Fact({
  icon: Icon,
  children
}: {
  icon: typeof ListTree
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <span className="flex min-w-0 items-center gap-1 text-xs text-chat-ink-secondary">
      <Icon aria-hidden className="size-3 shrink-0 text-chat-ink-tertiary" />
      <span className="truncate">{children}</span>
    </span>
  )
}

function TaskDraftFacts({ draft }: { draft: TaskDraft }): React.JSX.Element | null {
  const lists = useTaskDraftLists(draft.projectId)
  const assignee = useActiveCollabUserName(draft.assigneeId)
  const listName =
    draft.taskListId === null
      ? null
      : (lists?.find((list) => list.id === draft.taskListId)?.name ?? null)
  const schedule = formatActiveCollabScheduleLabel(draft.startOn, draft.dueOn)
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <Fact icon={ListTree}>
        {listName ?? translate('auto.components.taskDrafts.defaultList', 'Default list')}
      </Fact>
      {draft.assigneeId !== null ? (
        <Fact icon={UserRound}>
          {assignee ?? translate('auto.components.taskDrafts.assigned', 'Assigned')}
        </Fact>
      ) : null}
      {schedule ? <Fact icon={CalendarDays}>{schedule}</Fact> : null}
      {draft.hiddenFromClients ? (
        <Fact icon={EyeOff}>
          {translate('auto.components.taskDrafts.hidden', 'Hidden from clients')}
        </Fact>
      ) : null}
      {draft.attachments.length > 0 ? (
        <Fact icon={Paperclip}>{draft.attachments.map((file) => file.name).join(', ')}</Fact>
      ) : null}
      {draft.labelNames.map((name, index) => (
        <ActiveCollabLabelChip key={name} label={{ id: -(index + 1), name, color: null }} />
      ))}
    </div>
  )
}

export function TaskDraftCard({
  draft,
  expanded,
  onExpand,
  stickyActions = false
}: {
  draft: TaskDraft
  expanded: boolean
  onExpand?: () => void
  /** Keeps the actions in view under a long description (the deck). */
  stickyActions?: boolean
}): React.JSX.Element {
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)

  const act = async (call: () => ReturnType<typeof window.api.taskDrafts.discard>) => {
    setBusy(true)
    const result = await call()
    setBusy(false)
    if (!result.ok) {
      showDraftToast({
        tone: 'danger',
        eyebrow: taskDraftFailureMessage(result),
        title: draft.name
      })
    }
  }

  if (editing) {
    return <TaskDraftEditor draft={draft} onClose={() => setEditing(false)} />
  }

  return (
    <div className="flex flex-col gap-2">
      <TaskDraftFacts draft={draft} />
      {draft.bodyText.trim() ? (
        <BotsCommentDraftBody
          text={draft.bodyText}
          lines={expanded ? null : 2}
          onExpand={expanded ? undefined : onExpand}
        />
      ) : null}
      {expanded && draft.amendNote ? (
        <p className="text-xs text-chat-ink-tertiary italic">{draft.amendNote}</p>
      ) : null}
      <div
        className={cn(
          'flex items-center gap-1',
          stickyActions && 'sticky bottom-0 bg-sidebar py-1.5'
        )}
      >
        <TaskDraftCreateButton draft={draft} disabled={busy} />
        <Button
          type="button"
          variant="ghost"
          size="xs"
          disabled={busy}
          onClick={() => setEditing(true)}
        >
          {translate('auto.components.taskDrafts.edit', 'Edit')}
        </Button>
        {draft.canUndo ? (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            disabled={busy}
            onClick={() => void act(() => window.api.taskDrafts.undo(draft.id))}
          >
            {translate('auto.components.taskDrafts.undo', 'Undo')}
          </Button>
        ) : null}
        <Button
          type="button"
          variant="ghost"
          size="xs"
          disabled={busy}
          className="ml-auto text-chat-ink-tertiary"
          onClick={() => void act(() => window.api.taskDrafts.discard(draft.id))}
        >
          {translate('auto.components.taskDrafts.discard', 'Discard')}
        </Button>
      </div>
    </div>
  )
}
