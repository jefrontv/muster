// Timed release of actioned comment drafts: settings, queue entries and the release-time rules.
import type { BotsCommentDraftFailure } from './bots-comment-draft-types'

export type CommentDraftReleaseMode = 'instant' | 'fixed' | 'stagger'

export type CommentDraftReleaseSettings = {
  mode: CommentDraftReleaseMode
  /** Fixed: delay after the click. Stagger: gap between sends. */
  minutes: number
  /** Up to this many minutes either way, picked at random per draft; 0 keeps timing exact. */
  variance: number
}

export const DEFAULT_COMMENT_DRAFT_RELEASE: CommentDraftReleaseSettings = {
  mode: 'instant',
  minutes: 5,
  variance: 0
}

export const COMMENT_DRAFT_VARIANCE_PRESETS = [1, 2, 5, 10] as const

export const DEFAULT_COMMENT_DRAFT_VARIANCE = 2

const MAX_VARIANCE = 60

// Variance never brings a send closer than this to the click or the previous send.
export const MIN_RELEASE_GAP_MS = 30_000

export function clampReleaseVariance(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 0
  }
  return Math.min(MAX_VARIANCE, Math.max(0, Math.round(value)))
}

/** A draft's own random offset, picked once at queue time so its countdown never jumps. */
export function pickReleaseJitterMs(variance: number, random: () => number = Math.random): number {
  return variance > 0 ? Math.round((random() * 2 - 1) * variance * 60_000) : 0
}

export const COMMENT_DRAFT_RELEASE_MINUTES = { min: 1, max: 240 } as const

export const COMMENT_DRAFT_RELEASE_PRESETS = [1, 2, 5, 10, 15, 30, 60] as const

export function clampReleaseMinutes(value: unknown): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : Number.NaN
  if (Number.isNaN(n)) {
    return DEFAULT_COMMENT_DRAFT_RELEASE.minutes
  }
  return Math.min(COMMENT_DRAFT_RELEASE_MINUTES.max, Math.max(COMMENT_DRAFT_RELEASE_MINUTES.min, n))
}

export type DraftKind = 'comment' | 'task'

/** Entries saved before tasks could queue have no kind; they are comments. */
export const entryKind = (entry: { kind?: DraftKind }): DraftKind => entry.kind ?? 'comment'

export function readCommentDraftRelease(
  settings: { commentDraftRelease?: Partial<CommentDraftReleaseSettings> } | null | undefined
): CommentDraftReleaseSettings {
  return readRelease(settings?.commentDraftRelease)
}

export function readTaskDraftRelease(
  settings: { taskDraftRelease?: Partial<CommentDraftReleaseSettings> } | null | undefined
): CommentDraftReleaseSettings {
  return readRelease(settings?.taskDraftRelease)
}

function readRelease(
  stored: Partial<CommentDraftReleaseSettings> | undefined
): CommentDraftReleaseSettings {
  const mode =
    stored?.mode === 'fixed' || stored?.mode === 'stagger' || stored?.mode === 'instant'
      ? stored.mode
      : DEFAULT_COMMENT_DRAFT_RELEASE.mode
  return {
    mode,
    minutes: clampReleaseMinutes(stored?.minutes),
    variance: clampReleaseVariance(stored?.variance)
  }
}

export type QueuedCommentDraft = {
  draftId: string
  kind?: DraftKind
  /** The draft version the user saw; a newer one goes back to drafts instead of posting. */
  version: number
  projectId: number
  taskId: number
  /** One line of the comment, for the queued list and toasts. */
  preview: string
  reassignTo?: number
  reassignName?: string
  spacing: Exclude<CommentDraftReleaseMode, 'instant'>
  minutes: number
  /** Random offset added to this draft's delay or gap. */
  jitterMs?: number
  actionedAt: number
  releaseAt: number
  /** Holds a send back, e.g. a backlog after relaunch or a retry while ActiveCollab is away. */
  notBefore?: number
}

export type CommentDraftQueueState = {
  entries: QueuedCommentDraft[]
  /** Why releases are waiting (ActiveCollab or Bots away); they retry rather than fail. */
  paused: string | null
  /** When the last stagger send went, so the next button tooltip can say when it would go. */
  lastReleasedAt: number | null
  /** The same for task drafts, which stagger on their own. */
  lastTaskReleasedAt?: number | null
}

export type CommentDraftReleaseOutcome = {
  entry: QueuedCommentDraft
} & (
  | {
      status: 'posted'
      reassignError?: string
      /** Task drafts only: the task ActiveCollab made. */
      createdTaskId?: number
      createdTaskNumber?: number
    }
  | { status: 'changed' }
  | { status: 'gone' }
  | { status: 'failed'; failure: BotsCommentDraftFailure }
)

export type QueueCommentDraftArgs = {
  id: string
  edit?: { bodyHtml: string; bodyText: string; baseVersion: number }
  reassignTo?: number
  reassignName?: string
}

const MINUTE = 60_000

/**
 * Release times for every entry, in click order. Fixed entries keep their own time; stagger
 * entries close up behind the last send so the gap between sends stays one interval.
 */
export function scheduleCommentDraftReleases(
  entries: readonly QueuedCommentDraft[],
  lastReleasedAt: number | null
): QueuedCommentDraft[] {
  const ordered = [...entries].sort((a, b) => a.actionedAt - b.actionedAt)
  let previous = lastReleasedAt
  return ordered.map((entry) => {
    const hold = entry.notBefore ?? 0
    const gap = Math.max(MIN_RELEASE_GAP_MS, entry.minutes * MINUTE + (entry.jitterMs ?? 0))
    if (entry.spacing === 'fixed') {
      return { ...entry, releaseAt: Math.max(hold, entry.actionedAt + gap) }
    }
    const releaseAt = Math.max(hold, entry.actionedAt + gap, previous === null ? 0 : previous + gap)
    previous = releaseAt
    return { ...entry, releaseAt }
  })
}

export type LastReleased = { comment: number | null; task: number | null }

export function lastReleasedOf(state: {
  lastReleasedAt: number | null
  lastTaskReleasedAt?: number | null
}): LastReleased {
  return { comment: state.lastReleasedAt, task: state.lastTaskReleasedAt ?? null }
}

/** Each kind staggers on its own: a task's gap counts from the previous task. */
export function scheduleDraftReleases(
  entries: readonly QueuedCommentDraft[],
  last: LastReleased
): QueuedCommentDraft[] {
  return (['comment', 'task'] as const).flatMap((kind) =>
    scheduleCommentDraftReleases(
      entries.filter((entry) => entryKind(entry) === kind),
      last[kind]
    )
  )
}

const PROBE_ID = '~probe'

/** Where a new click would land, for the button tooltip: ms from now and place in line. */
export function previewCommentDraftRelease(
  settings: CommentDraftReleaseSettings,
  entries: readonly QueuedCommentDraft[],
  lastReleasedAt: number | null,
  now: number,
  kind: DraftKind = 'comment'
): { inMs: number; position: number } | null {
  if (settings.mode === 'instant') {
    return null
  }
  const probe: QueuedCommentDraft = {
    draftId: PROBE_ID,
    kind,
    version: 1,
    projectId: 0,
    taskId: 0,
    preview: '',
    spacing: settings.mode,
    minutes: settings.minutes,
    actionedAt: now,
    releaseAt: now
  }
  const mineOnly = entries.filter((entry) => entryKind(entry) === kind)
  const scheduled = scheduleCommentDraftReleases([...mineOnly, probe], lastReleasedAt)
  const mine = scheduled.find((entry) => entry.draftId === PROBE_ID)
  if (!mine) {
    return null
  }
  const position = scheduled.filter((entry) => entry.releaseAt <= mine.releaseAt).length
  return { inMs: Math.max(0, mine.releaseAt - now), position }
}
