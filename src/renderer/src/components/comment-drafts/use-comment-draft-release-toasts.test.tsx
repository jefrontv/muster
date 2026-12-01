// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  CommentDraftReleaseOutcome,
  QueuedCommentDraft
} from '../../../../shared/comment-draft-release'
import { useCommentDraftReleaseToasts } from './use-comment-draft-release-toasts'

const custom = vi.hoisted(() => vi.fn())
vi.mock('sonner', () => ({ toast: { custom, dismiss: vi.fn() } }))

let emit: ((outcome: CommentDraftReleaseOutcome) => void) | null = null

function entry(id: string): QueuedCommentDraft {
  return {
    draftId: id,
    version: 1,
    projectId: 1,
    taskId: 2,
    preview: id,
    spacing: 'fixed',
    minutes: 1,
    actionedAt: 0,
    releaseAt: 0
  }
}

beforeEach(() => {
  vi.useFakeTimers()
  custom.mockClear()
  Object.defineProperty(window, 'api', {
    configurable: true,
    value: {
      bots: {
        onCommentDraftReleased: (cb: (outcome: CommentDraftReleaseOutcome) => void) => {
          emit = cb
          return () => {
            emit = null
          }
        }
      }
    }
  })
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('useCommentDraftReleaseToasts', () => {
  it('shows one toast for posts that land together', () => {
    renderHook(() => useCommentDraftReleaseToasts())
    act(() => {
      emit?.({ entry: entry('a'), status: 'posted' })
      emit?.({ entry: entry('b'), status: 'posted' })
    })
    expect(custom).not.toHaveBeenCalled()
    act(() => {
      vi.advanceTimersByTime(3_000)
    })
    expect(custom).toHaveBeenCalledTimes(1)
  })

  it('shows a draft sent back to drafts straight away', () => {
    renderHook(() => useCommentDraftReleaseToasts())
    act(() => {
      emit?.({ entry: entry('a'), status: 'changed' })
    })
    expect(custom).toHaveBeenCalledTimes(1)
  })
})
