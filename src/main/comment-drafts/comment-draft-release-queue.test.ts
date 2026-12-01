import { describe, expect, it, vi } from 'vitest'
import type {
  CommentDraftReleaseOutcome,
  QueuedCommentDraft
} from '../../shared/comment-draft-release'
import {
  MIN_RELEASE_GAP_MS,
  entryKind,
  pickReleaseJitterMs,
  scheduleCommentDraftReleases,
  scheduleDraftReleases
} from '../../shared/comment-draft-release'
import {
  createCommentDraftReleaseQueue,
  LAUNCH_SPACING_MS,
  RETRY_MS,
  type CommentDraftReleaseRetry,
  type PersistedCommentDraftQueue
} from './comment-draft-release-queue'

const MIN = 60_000

function entry(
  id: string,
  over: Partial<QueuedCommentDraft> = {}
): Omit<QueuedCommentDraft, 'releaseAt'> {
  return {
    draftId: id,
    version: 1,
    projectId: 1,
    taskId: 2,
    preview: id,
    spacing: 'stagger',
    minutes: 5,
    actionedAt: 0,
    ...over
  }
}

function harness(
  opts: {
    release?: (
      e: QueuedCommentDraft
    ) => Promise<CommentDraftReleaseOutcome | CommentDraftReleaseRetry>
    loaded?: PersistedCommentDraftQueue | null
  } = {}
) {
  let now = 0
  let timer: { fn: () => void; at: number } | null = null
  const released: CommentDraftReleaseOutcome[] = []
  const saved: PersistedCommentDraftQueue[] = []
  const release = vi.fn(
    opts.release ?? (async (e: QueuedCommentDraft) => ({ entry: e, status: 'posted' as const }))
  )
  const queue = createCommentDraftReleaseQueue({
    now: () => now,
    load: async () => opts.loaded ?? null,
    save: async (s) => {
      saved.push(s)
    },
    release,
    onChange: () => {},
    onReleased: (o) => released.push(o),
    setTimer: (fn, ms) => {
      timer = { fn, at: now + ms }
      return timer
    },
    clearTimer: () => {
      timer = null
    }
  })
  // Steps time forward, firing the armed timer whenever it falls due.
  const advance = async (ms: number) => {
    const end = now + ms
    while (timer && timer.at <= end) {
      now = timer.at
      const t = timer
      timer = null
      t.fn()
      await vi.waitFor(() => {})
      await Promise.resolve()
      await Promise.resolve()
    }
    now = end
  }
  return {
    queue,
    release,
    released,
    saved,
    advance,
    setNow: (t: number) => (now = t),
    getNow: () => now
  }
}

describe('scheduleCommentDraftReleases', () => {
  it('keeps fixed entries on their own clock', () => {
    const out = scheduleCommentDraftReleases(
      [
        { ...entry('a', { spacing: 'fixed', actionedAt: 0 }), releaseAt: 0 },
        { ...entry('b', { spacing: 'fixed', actionedAt: 1000 }), releaseAt: 0 }
      ],
      null
    )
    expect(out.map((e) => e.releaseAt)).toEqual([5 * MIN, 5 * MIN + 1000])
  })

  it('spaces stagger entries one interval apart, the first waiting one interval', () => {
    const out = scheduleCommentDraftReleases(
      [
        { ...entry('a'), releaseAt: 0 },
        { ...entry('b', { actionedAt: 10 }), releaseAt: 0 },
        { ...entry('c', { actionedAt: 20 }), releaseAt: 0 }
      ],
      null
    )
    expect(out.map((e) => e.releaseAt)).toEqual([5 * MIN, 10 * MIN, 15 * MIN])
  })

  it("adds each entry's own jitter, never closer than the minimum gap", () => {
    const out = scheduleCommentDraftReleases(
      [
        { ...entry('a', { jitterMs: 2 * MIN }), releaseAt: 0 },
        { ...entry('b', { actionedAt: 10, jitterMs: -60 * MIN }), releaseAt: 0 }
      ],
      null
    )
    expect(out[0].releaseAt).toBe(7 * MIN)
    expect(out[1].releaseAt).toBe(7 * MIN + MIN_RELEASE_GAP_MS)
  })

  it('picks jitter within plus or minus the variance', () => {
    expect(pickReleaseJitterMs(0)).toBe(0)
    expect(pickReleaseJitterMs(2, () => 0)).toBe(-2 * MIN)
    expect(pickReleaseJitterMs(2, () => 1)).toBe(2 * MIN)
  })

  it('starts the stagger chain after the last send', () => {
    const out = scheduleCommentDraftReleases(
      [{ ...entry('a', { actionedAt: 0 }), releaseAt: 0 }],
      4 * MIN
    )
    expect(out[0].releaseAt).toBe(9 * MIN)
  })
})

describe('createCommentDraftReleaseQueue', () => {
  it('releases stagger entries one interval apart', async () => {
    const h = harness()
    await h.queue.start()
    h.queue.enqueue(entry('a'))
    h.queue.enqueue(entry('b', { actionedAt: 1 }))
    await h.advance(5 * MIN)
    expect(h.released.map((o) => o.entry.draftId)).toEqual(['a'])
    await h.advance(5 * MIN)
    expect(h.released.map((o) => o.entry.draftId)).toEqual(['a', 'b'])
  })

  it('closes the gap when a stagger entry is cancelled', async () => {
    const h = harness()
    await h.queue.start()
    h.queue.enqueue(entry('a'))
    h.queue.enqueue(entry('b', { actionedAt: 1 }))
    h.queue.enqueue(entry('c', { actionedAt: 2 }))
    expect(h.queue.cancel('b')).toBe(true)
    expect(h.queue.state().entries.map((e) => e.releaseAt)).toEqual([5 * MIN, 10 * MIN])
  })

  it('hides queued and in-flight ids', async () => {
    let finish: (() => void) | null = null
    const h = harness({
      release: (e) =>
        new Promise((resolve) => {
          finish = () => resolve({ entry: e, status: 'posted' })
        })
    })
    await h.queue.start()
    h.queue.enqueue(entry('a'))
    h.queue.releaseNow('a')
    await h.advance(0)
    expect(h.queue.state().entries).toEqual([])
    expect(h.queue.has('a')).toBe(true)
    expect(h.queue.cancel('a')).toBe(false)
    finish!()
    await vi.waitFor(() => expect(h.queue.has('a')).toBe(false))
  })

  it('pushes a draft back a minute, and stagger drafts behind it with it', async () => {
    const h = harness()
    await h.queue.start()
    h.queue.enqueue(entry('a'))
    h.queue.enqueue(entry('b', { actionedAt: 1 }))
    expect(h.queue.delay('a', MIN)).toBe(true)
    expect(h.queue.state().entries.map((e) => e.releaseAt)).toEqual([6 * MIN, 11 * MIN])
  })

  it('sends a picked entry now, ahead of its time', async () => {
    const h = harness()
    await h.queue.start()
    h.queue.enqueue(entry('a'))
    h.queue.releaseNow('a')
    await h.advance(0)
    expect(h.released).toHaveLength(1)
  })

  it('waits and retries when the release cannot be tried', async () => {
    let attempts = 0
    const h = harness({
      release: async (e) => {
        attempts++
        return attempts === 1
          ? { status: 'retry', reason: 'ActiveCollab is not connected.' }
          : { entry: e, status: 'posted' }
      }
    })
    await h.queue.start()
    h.queue.enqueue(entry('a', { spacing: 'fixed', minutes: 1 }))
    await h.advance(MIN)
    expect(h.queue.state().paused).toBe('ActiveCollab is not connected.')
    expect(h.released).toHaveLength(0)
    await h.advance(RETRY_MS)
    expect(h.released).toHaveLength(1)
    expect(h.queue.state().paused).toBeNull()
  })

  it('spaces a backlog found at launch', async () => {
    const h = harness({
      loaded: {
        lastReleasedAt: null,
        entries: [
          { ...entry('a', { spacing: 'fixed', minutes: 1 }), releaseAt: 0 },
          { ...entry('b', { spacing: 'fixed', minutes: 1, actionedAt: 1 }), releaseAt: 0 }
        ]
      }
    })
    h.setNow(60 * MIN)
    await h.queue.start()
    const [a, b] = h.queue.state().entries
    expect(b.releaseAt - a.releaseAt).toBe(LAUNCH_SPACING_MS)
    expect(a.releaseAt).toBeGreaterThan(60 * MIN)
  })

  it('persists the queue on every change', async () => {
    const h = harness()
    await h.queue.start()
    h.queue.enqueue(entry('a'))
    expect(h.saved.at(-1)?.entries.map((e) => e.draftId)).toEqual(['a'])
    h.queue.cancelAll()
    expect(h.saved.at(-1)?.entries).toEqual([])
  })
})

describe('draft kinds', () => {
  it('staggers tasks on their own clock, apart from comments', () => {
    const out = scheduleDraftReleases(
      [
        { ...entry('c1'), releaseAt: 0 },
        { ...entry('t1', { kind: 'task', minutes: 2 }), releaseAt: 0 },
        { ...entry('c2'), releaseAt: 0 },
        { ...entry('t2', { kind: 'task', minutes: 2 }), releaseAt: 0 }
      ],
      { comment: null, task: null }
    )
    const at = Object.fromEntries(out.map((e) => [e.draftId, e.releaseAt]))
    expect(at).toEqual({ c1: 5 * MIN, c2: 10 * MIN, t1: 2 * MIN, t2: 4 * MIN })
  })

  it('treats entries saved without a kind as comments', () => {
    expect(entryKind(entry('old'))).toBe('comment')
  })

  it('cancels and sends one kind without touching the other', async () => {
    const h = harness()
    await h.queue.start()
    h.queue.enqueue(entry('c1'))
    h.queue.enqueue(entry('t1', { kind: 'task' }))
    h.queue.cancelAll('task')
    expect([...h.queue.ids()]).toEqual(['c1'])
    h.queue.enqueue(entry('t2', { kind: 'task' }))
    h.queue.releaseAll('task')
    await h.advance(1000)
    expect(h.release.mock.calls.map(([e]) => e.draftId)).toEqual(['t2'])
    expect([...h.queue.ids()]).toEqual(['c1'])
  })

  it('records the last task send separately', async () => {
    const h = harness()
    await h.queue.start()
    h.queue.enqueue(entry('t1', { kind: 'task', minutes: 1 }))
    await h.advance(MIN)
    expect(h.queue.state()).toMatchObject({ lastReleasedAt: null, lastTaskReleasedAt: MIN })
  })
})
