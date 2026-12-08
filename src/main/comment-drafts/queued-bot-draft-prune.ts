// A bot can discard its own comment draft after the person queued it; the queue must drop it, not fire on it.
import { entryKind, type QueuedCommentDraft } from '../../shared/comment-draft-release'
import { AGENT_DRAFT_ID_PREFIX } from './agent-comment-draft-store'

/** Queued bot comment drafts that are no longer waiting in the Bots server. */
export function goneBotDraftIds(
  entries: readonly QueuedCommentDraft[],
  waitingBotDraftIds: ReadonlySet<string>
): string[] {
  return entries
    .filter((e) => entryKind(e) === 'comment' && !e.draftId.startsWith(AGENT_DRAFT_ID_PREFIX))
    .map((e) => e.draftId)
    .filter((id) => !waitingBotDraftIds.has(id))
}
