// The Tasks tab's "Assigned to me | Drafts" switch; it only appears while task drafts exist.
import type React from 'react'
import { useState } from 'react'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { translate } from '@/i18n/i18n'
import { entryKind } from '../../../../shared/comment-draft-release'
import { TASK_DRAFT_ID_PREFIX, type TaskDraft } from '../../../../shared/task-draft-types'
import { useCommentDraftFocusRequest } from '../comment-drafts/comment-draft-focus-request'
import { useCommentDraftQueue } from '../comment-drafts/comment-draft-queue-feed'
import type { DraftsBrowserFeed } from '../comment-drafts/DraftsBrowser'
import { useTaskDrafts } from './task-drafts-feed'

export type TasksPanelDraftsView = {
  feed: DraftsBrowserFeed<TaskDraft>
  /** Waiting plus queued task drafts across projects; 0 hides the switch. */
  count: number
  showDrafts: boolean
  setShowDrafts: (show: boolean) => void
}

export function useTasksPanelDraftsView(projectId: number | null): TasksPanelDraftsView {
  const feed = useTaskDrafts(projectId)
  const queue = useCommentDraftQueue()
  // Every project counts: the browser's This project / All pills handle the scope.
  const queued = queue.entries.filter((entry) => entryKind(entry) === 'task').length
  const count = feed.drafts.length + queued
  const [showDrafts, setShowDrafts] = useState(false)
  const focusRequest = useCommentDraftFocusRequest()
  const [seenFocus, setSeenFocus] = useState(0)
  // Review on a task draft toast opens the Drafts view, which then focuses the draft.
  if (
    focusRequest &&
    focusRequest.seq !== seenFocus &&
    focusRequest.id.startsWith(TASK_DRAFT_ID_PREFIX)
  ) {
    setSeenFocus(focusRequest.seq)
    setShowDrafts(true)
  }
  // Nothing left to show: fall back to the assigned list instead of an empty switch.
  if (showDrafts && feed.loaded && feed.drafts.length === 0 && queued === 0) {
    setShowDrafts(false)
  }
  return { feed, count, showDrafts, setShowDrafts }
}

export function TasksPanelDraftsToggle({
  view
}: {
  view: TasksPanelDraftsView
}): React.JSX.Element {
  return (
    <ToggleGroup
      type="single"
      variant="segmented"
      size="sm"
      value={view.showDrafts ? 'drafts' : 'mine'}
      onValueChange={(value) => {
        if (value) {
          view.setShowDrafts(value === 'drafts')
        }
      }}
      className="w-full"
    >
      <ToggleGroupItem value="mine" className="flex-1">
        {translate('auto.components.taskDrafts.toggleMine', 'Assigned to me')}
      </ToggleGroupItem>
      <ToggleGroupItem value="drafts" className="flex-1">
        {translate('auto.components.taskDrafts.toggleDrafts', 'Drafts')}
        <span className="ml-1 tabular-nums">{view.count}</span>
      </ToggleGroupItem>
    </ToggleGroup>
  )
}
