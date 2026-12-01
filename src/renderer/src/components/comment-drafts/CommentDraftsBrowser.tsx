// Comment drafts in the shared drafts browser; used by the sidebar tab and the Bots panel.
import { MessageSquareText } from 'lucide-react'
import type React from 'react'
import { translate } from '@/i18n/i18n'
import type { BotsCommentDraft } from '../../../../shared/bots-comment-draft-types'
import { CommentDraftList } from './CommentDraftList'
import { CommentDraftsStack } from './CommentDraftsStack'
import { DraftsBrowser, type DraftsBrowserKind } from './DraftsBrowser'
import type { ScopedCommentDrafts } from './comment-draft-project-filter'
import { filterCommentDrafts } from './comment-draft-search'

type CommentFeed = Pick<
  ScopedCommentDrafts,
  'drafts' | 'scoped' | 'hasScope' | 'tasks' | 'error' | 'loaded'
>

function commentKind(tasks: CommentFeed['tasks']): DraftsBrowserKind<BotsCommentDraft> {
  return {
    kind: 'comment',
    title: translate('auto.components.bots.commentDrafts.title', 'Comment drafts'),
    searchPlaceholder: translate(
      'auto.components.commentDrafts.searchPlaceholder',
      'Search tasks and comments'
    ),
    emptyBody: translate(
      'auto.components.commentDrafts.sidebarEmptyBody',
      'Comments your bots and agents draft show up here for you to post.'
    ),
    EmptyIcon: MessageSquareText,
    filter: (drafts, query) => filterCommentDrafts([...drafts], tasks, query),
    renderList: (drafts) => <CommentDraftList drafts={drafts} tasks={tasks} />,
    renderStack: (drafts, key) => <CommentDraftsStack key={key} drafts={drafts} tasks={tasks} />
  }
}

export function CommentDraftsBrowser({
  feed,
  title,
  headerEnd
}: {
  feed: CommentFeed
  title?: React.ReactNode
  headerEnd?: React.ReactNode
}): React.JSX.Element {
  return (
    <DraftsBrowser feed={feed} kind={commentKind(feed.tasks)} title={title} headerEnd={headerEnd} />
  )
}
