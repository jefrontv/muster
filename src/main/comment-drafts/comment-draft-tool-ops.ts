// The GUI side of the MCP comment draft tools; arguments arrive from the site bridge.
import type {
  AgentCommentDraftSource,
  BotsCommentDraft
} from '../../shared/bots-comment-draft-types'
import { dropBlankLineBeforeLists } from '../../shared/activecollab-list-lead-in'
import { AgentDraftError, type AgentCommentDraftStore } from './agent-comment-draft-store'
import {
  NO_RELEASE_QUEUE,
  queuedDraftLookup,
  releasesAt,
  type DraftReleaseAccess,
  type QueuedDraftLookup
} from './draft-release-access'

export const COMMENT_DRAFT_TOOL_OPS = ['queue', 'list', 'amend', 'discard'] as const
export type CommentDraftToolOp = (typeof COMMENT_DRAFT_TOOL_OPS)[number]

const MAX_BODY = 200_000

export function isCommentDraftToolOp(value: unknown): value is CommentDraftToolOp {
  return (COMMENT_DRAFT_TOOL_OPS as readonly unknown[]).includes(value)
}

// TypeError reaches the agent as a 400 it can fix.
function positiveInt(args: Record<string, unknown>, key: string): number {
  const value = args[key]
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) {
    throw new TypeError(`${key} must be a positive whole number.`)
  }
  return value
}

function body(args: Record<string, unknown>): string {
  const value = args.body_html
  if (typeof value !== 'string' || !value.trim() || value.length > MAX_BODY) {
    throw new TypeError('body_html must be non-empty comment HTML.')
  }
  return dropBlankLineBeforeLists(value)
}

function paths(args: Record<string, unknown>): string[] | undefined {
  const value = args.attachments
  if (value === undefined) {
    return undefined
  }
  if (!Array.isArray(value) || !value.every((p) => typeof p === 'string' && p)) {
    throw new TypeError('attachments must be a list of file paths.')
  }
  return value as string[]
}

function attachmentSummary(draft: BotsCommentDraft): { name: string; added_by: string }[] {
  return draft.attachments.map((f) => ({
    name: f.name,
    added_by: f.addedBy === 'bot' ? 'agent' : 'user'
  }))
}

function summary(draft: BotsCommentDraft, queued: QueuedDraftLookup): Record<string, unknown> {
  const hit = queued(draft.id)
  return {
    id: draft.id,
    number: draft.number,
    project_id: draft.projectId,
    task_id: draft.taskId,
    // The store keeps queued drafts as waiting; agents need to know the user already approved it.
    status: hit ? 'queued' : draft.status,
    ...(hit ? { queued: { releases_at: releasesAt(hit.entry), paused_reason: hit.paused } } : {}),
    version: draft.version,
    edited_by: draft.editedBy === 'bot' ? 'agent' : 'user',
    attachments: attachmentSummary(draft),
    body_html: draft.bodyHtml
  }
}

const draftRef = (args: Record<string, unknown>): string => {
  const ref = args.draft
  if ((typeof ref !== 'string' || !ref.trim()) && typeof ref !== 'number') {
    throw new TypeError('draft must be a draft id or its waiting number.')
  }
  return String(ref).trim()
}

async function discard(
  store: AgentCommentDraftStore,
  ref: string,
  release: DraftReleaseAccess,
  queued: QueuedDraftLookup
): Promise<Record<string, unknown>> {
  const listed = await store.list('waiting')
  const waiting = listed.ok ? listed.value : []
  const target = waiting.find((d) => d.id === ref || `${d.number}` === ref.replace('#', ''))
  if (!target) {
    throw new TypeError(`No waiting draft matches ${ref}. Call list_comment_drafts for the ids.`)
  }
  const hit = queued(target.id)
  // Cancelled first, so the queue never fires on a draft that is gone.
  if (hit) {
    release.cancel(target.id)
  }
  const result = await store.setStatus(target.id, 'discarded')
  if (!result.ok) {
    throw new TypeError(
      'message' in result ? result.message : `Draft ${ref} could not be discarded.`
    )
  }
  const notes = [
    target.editedBy === 'user' ? ' The user had edited it.' : '',
    hit ? ` It was queued to post at ${releasesAt(hit.entry)} and will not post now.` : ''
  ].join('')
  return {
    ...summary(result.value, () => null),
    message: `Discarded draft #${target.number} for task ${target.taskId}.${notes}`
  }
}

export async function runCommentDraftToolOp(
  store: AgentCommentDraftStore,
  op: CommentDraftToolOp,
  args: Record<string, unknown>,
  source: AgentCommentDraftSource,
  release: DraftReleaseAccess = NO_RELEASE_QUEUE
): Promise<unknown> {
  const queued = queuedDraftLookup(release)
  // Editing a queued draft bumps its version, so the release hands it back for re-approval.
  const unqueuedNote = (id: string): string => {
    const hit = queued(id)
    return hit
      ? ` It was queued to post at ${releasesAt(hit.entry)}; this change takes it out of the queue until the user approves it again.`
      : ''
  }
  try {
    if (op === 'queue') {
      const { draft, replaced } = store.queue({
        projectId: positiveInt(args, 'project_id'),
        taskId: positiveInt(args, 'task_id'),
        bodyHtml: body(args),
        attachments: paths(args),
        source
      })
      return {
        ...summary(draft, () => null),
        message: replaced
          ? `Replaced the waiting draft #${draft.number} for this task. The user reviews and posts it in Muster.${unqueuedNote(draft.id)}`
          : `Queued as draft #${draft.number}. The user reviews and posts it in Muster; you cannot post it.`
      }
    }
    if (op === 'discard') {
      return await discard(store, draftRef(args), release, queued)
    }
    if (op === 'amend') {
      const note = typeof args.note === 'string' ? args.note : undefined
      const baseVersion = Number.isInteger(args.base_version)
        ? Number(args.base_version)
        : undefined
      const draft = store.amend({
        draft: draftRef(args),
        bodyHtml: body(args),
        note,
        baseVersion,
        attachments: paths(args),
        source
      })
      return {
        ...summary(draft, () => null),
        message: `Draft #${draft.number} is now version ${draft.version}.${unqueuedNote(draft.id)}`
      }
    }
    const status = args.status === 'all' ? 'all' : 'waiting'
    const listed = await store.list(status)
    const drafts = listed.ok ? listed.value : []
    const taskId = typeof args.task_id === 'number' ? args.task_id : null
    return {
      drafts: drafts
        .filter((d) => taskId === null || d.taskId === taskId)
        .map((d) => summary(d, queued))
    }
  } catch (error) {
    throw error instanceof AgentDraftError ? new TypeError(error.message) : error
  }
}
