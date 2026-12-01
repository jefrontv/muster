// Comments | Tasks switch for the Bots drafts panel; it only shows while both kinds have drafts.
import type React from 'react'
import { useState } from 'react'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { translate } from '@/i18n/i18n'
import { entryKind, type DraftKind } from '../../../../shared/comment-draft-release'
import { TASK_DRAFT_ID_PREFIX } from '../../../../shared/task-draft-types'
import { useCommentDraftFocusRequest } from '../comment-drafts/comment-draft-focus-request'
import { useCommentDraftQueue } from '../comment-drafts/comment-draft-queue-feed'

export type BotsDraftKindState = {
  kind: DraftKind
  setKind: (kind: DraftKind) => void
  counts: Record<DraftKind, number>
  /** Both kinds have waiting or queued drafts, so the switch is worth showing. */
  both: boolean
}

export function useBotsDraftKind(waiting: Record<DraftKind, number>): BotsDraftKindState {
  const queue = useCommentDraftQueue()
  const queued = (kind: DraftKind): number =>
    queue.entries.filter((entry) => entryKind(entry) === kind).length
  const counts = {
    comment: waiting.comment + queued('comment'),
    task: waiting.task + queued('task')
  }
  const [picked, setKind] = useState<DraftKind>('comment')
  const focusRequest = useCommentDraftFocusRequest()
  const [seenFocus, setSeenFocus] = useState(0)
  // Review on a toast switches to the side that holds the draft.
  if (focusRequest && focusRequest.seq !== seenFocus) {
    setSeenFocus(focusRequest.seq)
    setKind(focusRequest.id.startsWith(TASK_DRAFT_ID_PREFIX) ? 'task' : 'comment')
  }
  const other: DraftKind = picked === 'comment' ? 'task' : 'comment'
  // An emptied side hands over to the other one rather than showing an empty list.
  const kind = counts[picked] === 0 && counts[other] > 0 ? other : picked
  return { kind, setKind, counts, both: counts.comment > 0 && counts.task > 0 }
}

export function BotsDraftsKindSwitch({ state }: { state: BotsDraftKindState }): React.JSX.Element {
  return (
    <ToggleGroup
      type="single"
      variant="segmented"
      size="sm"
      value={state.kind}
      onValueChange={(value) => {
        if (value === 'comment' || value === 'task') {
          state.setKind(value)
        }
      }}
      aria-label={translate('auto.components.bots.drafts.kind', 'Draft type')}
    >
      <ToggleGroupItem value="comment" className="flex-1">
        {translate('auto.components.bots.drafts.comments', 'Comments')}
        <span className="ml-1 tabular-nums">{state.counts.comment}</span>
      </ToggleGroupItem>
      <ToggleGroupItem value="task" className="flex-1">
        {translate('auto.components.bots.drafts.tasks', 'Tasks')}
        <span className="ml-1 tabular-nums">{state.counts.task}</span>
      </ToggleGroupItem>
    </ToggleGroup>
  )
}
