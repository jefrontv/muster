// Holds actioned drafts until their release time, then posts them one at a time.
import {
  entryKind,
  scheduleDraftReleases,
  type DraftKind,
  type CommentDraftQueueState,
  type CommentDraftReleaseOutcome,
  type QueuedCommentDraft
} from '../../shared/comment-draft-release'

/** A release that could not be tried yet (ActiveCollab or Bots away); the entry waits. */
export type CommentDraftReleaseRetry = { status: 'retry'; reason: string }

export type PersistedCommentDraftQueue = {
  entries: QueuedCommentDraft[]
  lastReleasedAt: number | null
  lastTaskReleasedAt?: number | null
}

export type CommentDraftReleaseQueueDeps = {
  now: () => number
  load: () => Promise<PersistedCommentDraftQueue | null>
  save: (state: PersistedCommentDraftQueue) => Promise<void>
  release: (
    entry: QueuedCommentDraft
  ) => Promise<CommentDraftReleaseOutcome | CommentDraftReleaseRetry>
  onChange: (state: CommentDraftQueueState) => void
  onReleased: (outcome: CommentDraftReleaseOutcome) => void
  setTimer: (fn: () => void, ms: number) => unknown
  clearTimer: (handle: unknown) => void
}

export type CommentDraftReleaseQueue = ReturnType<typeof createCommentDraftReleaseQueue>

export const RETRY_MS = 60_000
// A backlog found at launch goes out spaced, never all at once.
export const LAUNCH_SPACING_MS = 10_000
const LAUNCH_GRACE_MS = 2_000
// Re-checked at least this often, so a clock jump after sleep never strands a send.
const MAX_WAIT_MS = 30_000

export function createCommentDraftReleaseQueue(deps: CommentDraftReleaseQueueDeps) {
  let entries: QueuedCommentDraft[] = []
  let lastReleasedAt: number | null = null
  let lastTaskReleasedAt: number | null = null
  const last = () => ({ comment: lastReleasedAt, task: lastTaskReleasedAt })
  const ofKind = (kind: DraftKind | undefined) => (e: QueuedCommentDraft) =>
    kind === undefined || entryKind(e) === kind
  let inFlight: QueuedCommentDraft | null = null
  let paused: string | null = null
  let urgent: string[] = []
  let timer: unknown = null
  let started = false

  const state = (): CommentDraftQueueState => ({
    entries: [...entries],
    paused,
    lastReleasedAt,
    lastTaskReleasedAt
  })

  const changed = (): void => {
    entries = scheduleDraftReleases(entries, last())
    const persisted = inFlight ? [inFlight, ...entries] : entries
    void deps.save({ entries: persisted, lastReleasedAt, lastTaskReleasedAt }).catch(() => {})
    deps.onChange(state())
    arm()
  }

  const arm = (): void => {
    if (timer !== null) {
      deps.clearTimer(timer)
      timer = null
    }
    if (!started || inFlight || entries.length === 0) {
      return
    }
    const next = urgent.length > 0 ? deps.now() : Math.min(...entries.map((e) => e.releaseAt))
    const wait = Math.min(MAX_WAIT_MS, Math.max(0, next - deps.now()))
    timer = deps.setTimer(() => {
      timer = null
      void fire()
    }, wait)
  }

  const nextDue = (): QueuedCommentDraft | null => {
    while (urgent.length > 0) {
      const id = urgent.shift()
      const entry = entries.find((e) => e.draftId === id)
      if (entry) {
        return entry
      }
    }
    const now = deps.now()
    const due = entries.filter((e) => e.releaseAt <= now).sort((a, b) => a.releaseAt - b.releaseAt)
    return due[0] ?? null
  }

  const fire = async (): Promise<void> => {
    if (inFlight) {
      return
    }
    const entry = nextDue()
    if (!entry) {
      arm()
      return
    }
    inFlight = entry
    entries = entries.filter((e) => e.draftId !== entry.draftId)
    let result: CommentDraftReleaseOutcome | CommentDraftReleaseRetry
    try {
      result = await deps.release(entry)
    } catch (error) {
      result = { status: 'retry', reason: error instanceof Error ? error.message : String(error) }
    }
    inFlight = null
    if (result.status === 'retry') {
      paused = result.reason
      entries = [...entries, { ...entry, notBefore: deps.now() + RETRY_MS }]
      changed()
      return
    }
    paused = null
    if (entry.spacing === 'stagger' && entryKind(entry) === 'task') {
      lastTaskReleasedAt = deps.now()
    } else if (entry.spacing === 'stagger') {
      lastReleasedAt = deps.now()
    }
    changed()
    deps.onReleased(result)
  }

  return {
    async start(): Promise<void> {
      const loaded = await deps.load().catch(() => null)
      const now = deps.now()
      lastReleasedAt = loaded?.lastReleasedAt ?? null
      lastTaskReleasedAt = loaded?.lastTaskReleasedAt ?? null
      // The backlog spacing runs in release order across both kinds.
      const scheduled = scheduleDraftReleases(loaded?.entries ?? [], last()).sort(
        (a, b) => a.releaseAt - b.releaseAt
      )
      let overdue = 0
      entries = scheduled.map((entry) =>
        entry.releaseAt <= now
          ? { ...entry, notBefore: now + LAUNCH_GRACE_MS + LAUNCH_SPACING_MS * overdue++ }
          : entry
      )
      started = true
      changed()
    },
    state,
    /** Every draft the queue holds, including one being posted right now. */
    has(id: string): boolean {
      return inFlight?.draftId === id || entries.some((e) => e.draftId === id)
    },
    ids(): Set<string> {
      const ids = new Set(entries.map((e) => e.draftId))
      if (inFlight) {
        ids.add(inFlight.draftId)
      }
      return ids
    },
    enqueue(entry: Omit<QueuedCommentDraft, 'releaseAt'>): void {
      entries = [
        ...entries.filter((e) => e.draftId !== entry.draftId),
        { ...entry, releaseAt: entry.actionedAt }
      ]
      changed()
    },
    /** False once the draft is already being posted. */
    cancel(id: string): boolean {
      if (!entries.some((e) => e.draftId === id)) {
        return false
      }
      entries = entries.filter((e) => e.draftId !== id)
      urgent = urgent.filter((u) => u !== id)
      changed()
      return true
    },
    /** Without a kind, every queued draft. */
    cancelAll(kind?: DraftKind): void {
      const dropped = new Set(entries.filter(ofKind(kind)).map((e) => e.draftId))
      entries = entries.filter((e) => !dropped.has(e.draftId))
      urgent = urgent.filter((id) => !dropped.has(id))
      changed()
    },
    /** Pushes one draft back; in stagger mode the drafts behind it move with it. */
    delay(id: string, ms: number): boolean {
      if (!entries.some((e) => e.draftId === id)) {
        return false
      }
      entries = entries.map((e) =>
        e.draftId === id ? { ...e, jitterMs: (e.jitterMs ?? 0) + ms } : e
      )
      changed()
      return true
    },
    releaseNow(id: string): void {
      if (entries.some((e) => e.draftId === id) && !urgent.includes(id)) {
        urgent = [...urgent, id]
        changed()
      }
    },
    releaseAll(kind?: DraftKind): void {
      const now = entries
        .filter(ofKind(kind))
        .sort((a, b) => a.releaseAt - b.releaseAt)
        .map((e) => e.draftId)
      urgent = [...urgent.filter((id) => !now.includes(id)), ...now]
      changed()
    },
    /** After sleep or a reconnect, look again straight away. */
    wake(): void {
      if (paused === null) {
        arm()
        return
      }
      const now = deps.now()
      entries = entries.map((e) =>
        e.notBefore && e.notBefore > now ? { ...e, notBefore: now } : e
      )
      changed()
    },
    stop(): void {
      started = false
      arm()
    }
  }
}
