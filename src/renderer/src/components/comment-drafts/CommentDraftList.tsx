// Waiting comment drafts as an inbox: collapsed rows show a preview and actions; one row opens to show it all.
import type React from 'react'
import { useState } from 'react'
import { ROW_HOVER } from '@/components/ui/hover-fill-classes'
import type {
  BotsCommentDraft,
  BotsCommentDraftTask
} from '../../../../shared/bots-comment-draft-types'
import { BotsCommentDraftCard } from '../bots/BotsCommentDraftCard'
import { CommentDraftHeading } from './CommentDraftHeading'

function DraftRow({
  draft,
  task,
  open,
  onToggle
}: {
  draft: BotsCommentDraft
  task: BotsCommentDraftTask | undefined
  open: boolean
  onToggle: () => void
}): React.JSX.Element {
  const bodyId = `comment-draft-${draft.id}`

  return (
    <li
      className={`border-b border-border px-3 py-2.5 transition-colors last:border-b-0 ${ROW_HOVER} has-[button:focus-visible]:bg-accent`}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={onToggle}
        // Focus tints the whole row (on the li) instead of drawing a rounded ring round the header.
        className="flex w-full min-w-0 flex-col gap-0.5 text-left outline-none"
      >
        <CommentDraftHeading draft={draft} task={task} />
      </button>
      <div id={bodyId} className="mt-1.5">
        <BotsCommentDraftCard draft={draft} task={task} bare expanded={open} onExpand={onToggle} />
      </div>
    </li>
  )
}

export function CommentDraftList({
  drafts,
  tasks
}: {
  drafts: BotsCommentDraft[]
  tasks: Record<number, BotsCommentDraftTask>
}): React.JSX.Element {
  // Rows start collapsed; their actions show either way.
  const [openId, setOpenId] = useState<string | null>(null)

  return (
    <ol className="flex flex-col">
      {drafts.map((draft) => (
        <DraftRow
          key={draft.id}
          draft={draft}
          task={tasks[draft.taskId]}
          open={openId === draft.id}
          onToggle={() => setOpenId(openId === draft.id ? null : draft.id)}
        />
      ))}
    </ol>
  )
}
