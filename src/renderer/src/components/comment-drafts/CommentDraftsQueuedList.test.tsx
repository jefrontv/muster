// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { QueuedCommentDraft } from '../../../../shared/comment-draft-release'
import {
  CommentDraftsQueuedList,
  filterQueuedDrafts,
  formatCountdown
} from './CommentDraftsQueuedList'

const bots = {
  cancelQueuedCommentDraft: vi.fn(async () => ({ ok: true as const, value: true })),
  releaseQueuedCommentDraftNow: vi.fn(async () => ({ ok: true as const, value: null })),
  cancelAllQueuedCommentDrafts: vi.fn(async () => {}),
  releaseAllQueuedCommentDrafts: vi.fn(async () => {}),
  delayQueuedCommentDraft: vi.fn(async () => ({ ok: true as const, value: true }))
}

function entry(over: Partial<QueuedCommentDraft> = {}): QueuedCommentDraft {
  return {
    draftId: 'd1',
    version: 1,
    projectId: 1,
    taskId: 2,
    preview: 'Next steps now sit in their own box',
    spacing: 'stagger',
    minutes: 5,
    actionedAt: Date.now(),
    releaseAt: Date.now() + 4 * 60_000,
    ...over
  }
}

beforeEach(() => {
  for (const fn of Object.values(bots)) {
    fn.mockClear()
  }
  Object.defineProperty(window, 'api', { value: { bots }, configurable: true })
})

afterEach(() => {
  cleanup()
})

describe('filterQueuedDrafts', () => {
  it('matches the task title, number, text and reassignee', () => {
    const tasks = { 2: { title: 'Shortlist next steps', taskNumber: 322, projectName: 'Ownworld' } }
    const list = [entry({ reassignName: 'Milli Lasky' })]
    expect(filterQueuedDrafts(list, tasks, 'shortlist')).toHaveLength(1)
    expect(filterQueuedDrafts(list, tasks, '322')).toHaveLength(1)
    expect(filterQueuedDrafts(list, tasks, 'milli')).toHaveLength(1)
    expect(filterQueuedDrafts(list, tasks, 'own box')).toHaveLength(1)
    expect(filterQueuedDrafts(list, tasks, 'footer')).toHaveLength(0)
  })
})

describe('formatCountdown', () => {
  it('reads as m:ss, and h:mm:ss past an hour', () => {
    expect(formatCountdown(65_000)).toBe('1:05')
    expect(formatCountdown(3_725_000)).toBe('1:02:05')
    expect(formatCountdown(-5)).toBe('0:00')
  })
})

describe('CommentDraftsQueuedList', () => {
  it('shows the task, the action and the countdown, with Cancel and Send now', () => {
    render(
      <CommentDraftsQueuedList
        feed={{
          entries: [entry({ reassignTo: 7, reassignName: 'Milli Lasky' })],
          paused: null,
          lastReleasedAt: null,
          tasks: { 2: { title: 'Shortlist next steps', taskNumber: 322, projectName: 'Ownworld' } }
        }}
        onBack={vi.fn()}
      />
    )
    expect(screen.getByText('Shortlist next steps')).toBeTruthy()
    expect(screen.getByText(/Post, reassign to Milli Lasky/)).toBeTruthy()
    expect(screen.getByText(/^(4:00|3:59)$/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(bots.cancelQueuedCommentDraft).toHaveBeenCalledWith('d1')
    fireEvent.click(screen.getByRole('button', { name: '+1 min' }))
    expect(bots.delayQueuedCommentDraft).toHaveBeenCalledWith('d1')
    fireEvent.click(screen.getByRole('button', { name: 'Send now' }))
    expect(bots.releaseQueuedCommentDraftNow).toHaveBeenCalledWith('d1')
  })

  it('says why sends are paused', () => {
    render(
      <CommentDraftsQueuedList
        feed={{
          entries: [entry()],
          paused: 'ActiveCollab is not connected.',
          lastReleasedAt: null,
          tasks: {}
        }}
        onBack={vi.fn()}
      />
    )
    expect(screen.getByRole('status').textContent).toContain('ActiveCollab is not connected.')
  })
})
