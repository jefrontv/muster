// Task drafts in the shared drafts browser: the Tasks tab's Drafts view and the Bots panel's Tasks side.
import { ListPlus } from 'lucide-react'
import type React from 'react'
import { translate } from '@/i18n/i18n'
import type { TaskDraft } from '../../../../shared/task-draft-types'
import { DraftList } from '../comment-drafts/DraftList'
import {
  DraftsBrowser,
  type DraftsBrowserFeed,
  type DraftsBrowserKind
} from '../comment-drafts/DraftsBrowser'
import { DraftsStack } from '../comment-drafts/DraftsStack'
import { TaskDraftCard } from './TaskDraftCard'
import { TaskDraftHeading, taskDraftTitle } from './TaskDraftHeading'
import { TaskDraftsCreateAll } from './TaskDraftsCreateAll'

export function filterTaskDrafts(drafts: readonly TaskDraft[], query: string): TaskDraft[] {
  const needle = query.trim().toLowerCase()
  if (!needle) {
    return [...drafts]
  }
  return drafts.filter((draft) =>
    [draft.name, draft.bodyText, ...draft.labelNames, `${draft.number ?? ''}`].some((part) =>
      part.toLowerCase().includes(needle)
    )
  )
}

function taskKind(): DraftsBrowserKind<TaskDraft> {
  return {
    kind: 'task',
    title: translate('auto.components.taskDrafts.title', 'Task drafts'),
    searchPlaceholder: translate(
      'auto.components.taskDrafts.searchPlaceholder',
      'Search task drafts'
    ),
    emptyBody: translate(
      'auto.components.taskDrafts.emptyBody',
      'Tasks your bots and agents draft show up here for you to create.'
    ),
    EmptyIcon: ListPlus,
    filter: filterTaskDrafts,
    renderList: (drafts) => (
      <DraftList
        drafts={drafts}
        heading={(draft) => <TaskDraftHeading draft={draft} />}
        body={(draft, open, onToggle) => (
          <TaskDraftCard draft={draft} expanded={open} onExpand={onToggle} />
        )}
      />
    ),
    renderStack: (drafts, key) => (
      <DraftsStack
        key={key}
        drafts={drafts}
        titleOf={taskDraftTitle}
        heading={(draft) => <TaskDraftHeading draft={draft} />}
        card={(draft) => <TaskDraftCard draft={draft} expanded stickyActions />}
      />
    ),
    footer: (drafts) => <TaskDraftsCreateAll drafts={drafts} />
  }
}

export function TaskDraftsBrowser({
  feed,
  title,
  headerEnd
}: {
  feed: DraftsBrowserFeed<TaskDraft>
  title?: React.ReactNode
  headerEnd?: React.ReactNode
}): React.JSX.Element {
  return <DraftsBrowser feed={feed} kind={taskKind()} title={title} headerEnd={headerEnd} />
}
