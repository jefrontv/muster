// Right sidebar tab: waiting comment drafts for the open project, with every project one click away.
import type React from 'react'
import { CommentDraftsBrowser } from './CommentDraftsBrowser'
import { useScopedCommentDrafts } from './comment-draft-project-filter'

export default function CommentDraftsSidebarPanel(): React.JSX.Element {
  return <CommentDraftsBrowser feed={useScopedCommentDrafts()} />
}
