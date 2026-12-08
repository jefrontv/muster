// What the MCP draft tools see of the timed release queue: when a draft posts, and cancelling it.
import type { CommentDraftQueueState, QueuedCommentDraft } from '../../shared/comment-draft-release'

export type DraftReleaseAccess = {
  state: () => CommentDraftQueueState | null
  /** False when the draft is not queued or is already being posted. */
  cancel: (id: string) => boolean
}

export type QueuedDraftLookup = (
  id: string
) => { entry: QueuedCommentDraft; paused: string | null } | null

export const NO_RELEASE_QUEUE: DraftReleaseAccess = { state: () => null, cancel: () => false }

export function releasesAt(entry: QueuedCommentDraft): string {
  return new Date(Math.max(entry.releaseAt, entry.notBefore ?? 0)).toISOString()
}

/** Reads the queue once, so one tool call answers from one snapshot. */
export function queuedDraftLookup(release: DraftReleaseAccess): QueuedDraftLookup {
  const state = release.state()
  return (id) => {
    const entry = state?.entries.find((e) => e.draftId === id)
    return entry ? { entry, paused: state?.paused ?? null } : null
  }
}
