// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { TaskDraft } from '../../../../shared/task-draft-types'
import { TaskDraftCreateButton } from './TaskDraftCreateButton'

const prefs = vi.hoisted(() => ({
  release: { mode: 'instant', minutes: 5, variance: 0 },
  confirm: false
}))

vi.mock('../comment-drafts/use-comment-draft-release-settings', () => ({
  useCommentDraftReleasePrefs: () => ({ ...prefs, setRelease: vi.fn(), setConfirm: vi.fn() }),
  currentCommentDraftRelease: () => prefs.release
}))
vi.mock('./task-draft-toasts', () => ({ showTaskCreated: vi.fn() }))
vi.mock('../comment-drafts/comment-draft-toasts', () => ({ showDraftToast: vi.fn() }))

const draft = { id: 'task-draft-1', name: 'Hero spacing', version: 1 } as TaskDraft
const create = vi.fn()
const queue = vi.fn()

beforeEach(() => {
  prefs.release = { mode: 'instant', minutes: 5, variance: 0 }
  prefs.confirm = false
  create.mockResolvedValue({
    ok: true,
    value: { draft, task: { id: 9, projectId: 1, taskNumber: 4, name: 'Hero spacing' } }
  })
  queue.mockResolvedValue({ ok: true, value: draft })
  ;(window as unknown as { api: unknown }).api = { taskDrafts: { create, queue } }
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.useRealTimers()
})

describe('TaskDraftCreateButton', () => {
  it('creates straight away when instant', async () => {
    render(<TaskDraftCreateButton draft={draft} />)
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Create task' }))
    })
    expect(create).toHaveBeenCalledWith({ id: 'task-draft-1', edit: undefined })
    expect(queue).not.toHaveBeenCalled()
  })

  it('queues under timed release', async () => {
    prefs.release = { mode: 'stagger', minutes: 5, variance: 0 }
    render(<TaskDraftCreateButton draft={draft} />)
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Queue create' }))
    })
    expect(queue).toHaveBeenCalledWith({ id: 'task-draft-1', edit: undefined })
    expect(create).not.toHaveBeenCalled()
  })

  it('asks first when confirm is on, and backs out on Escape', async () => {
    prefs.confirm = true
    render(<TaskDraftCreateButton draft={draft} />)
    fireEvent.click(screen.getByRole('button', { name: 'Create task' }))
    expect(create).not.toHaveBeenCalled()
    fireEvent.keyDown(screen.getByRole('group', { name: 'Create this task?' }), { key: 'Escape' })
    expect(screen.getByRole('button', { name: 'Create task' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Create task' }))
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Confirm create' }))
    })
    expect(create).toHaveBeenCalledTimes(1)
  })

  it('drops the prompt after a few seconds', () => {
    vi.useFakeTimers()
    prefs.confirm = true
    render(<TaskDraftCreateButton draft={draft} />)
    fireEvent.click(screen.getByRole('button', { name: 'Create task' }))
    act(() => {
      vi.advanceTimersByTime(5_000)
    })
    expect(screen.queryByRole('group')).toBeNull()
  })
})
