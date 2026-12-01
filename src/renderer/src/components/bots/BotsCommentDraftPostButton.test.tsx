// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAppStore } from '@/store'
import { BotsCommentDraftPostButton } from './BotsCommentDraftPostButton'
import { postCommentDraft } from './bots-comment-draft-post-action'
import type { BotsCommentDraft } from '../../../../shared/bots-comment-draft-types'

vi.mock('./BotsReassignMemberMenu', () => ({ BotsReassignMemberMenu: () => null }))
vi.mock('./bots-draft-task-subscribers', () => ({ loadTaskSubscribers: async () => [] }))

const initialSettings = useAppStore.getState().settings

function setPrefs(prefs: { mode?: 'instant' | 'fixed' | 'stagger'; confirm?: boolean }): void {
  useAppStore.setState({
    settings: {
      ...initialSettings,
      commentDraftRelease: { mode: prefs.mode ?? 'instant', minutes: 5 },
      confirmCommentDraftPosts: prefs.confirm ?? false
    } as never
  })
}

function renderButton(onPost = vi.fn()) {
  render(
    <BotsCommentDraftPostButton
      label="Post"
      size="xs"
      busy={false}
      disabled={false}
      projectId={1}
      taskId={2}
      handBackPeople={[]}
      getBodyHtml={() => ''}
      onPost={onPost}
    />
  )
  return onPost
}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  useAppStore.setState({ settings: initialSettings })
})

describe('BotsCommentDraftPostButton', () => {
  it('posts on one click by default', () => {
    setPrefs({})
    const onPost = renderButton()
    fireEvent.click(screen.getByRole('button', { name: 'Post' }))
    expect(onPost).toHaveBeenCalledTimes(1)
  })

  it('says Queue post in timed release', () => {
    setPrefs({ mode: 'stagger' })
    renderButton()
    expect(screen.getByRole('button', { name: 'Queue post' })).toBeTruthy()
  })

  it('needs a second click when confirm is on, and disarms on its own', () => {
    setPrefs({ confirm: true })
    const onPost = renderButton()
    fireEvent.click(screen.getByRole('button', { name: 'Post' }))
    expect(onPost).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Confirm post' }))
    expect(onPost).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: 'Post' }))
    expect(screen.getByRole('button', { name: 'Confirm post' })).toBeTruthy()
    act(() => {
      vi.advanceTimersByTime(6_000)
    })
    expect(screen.getByRole('button', { name: 'Post' })).toBeTruthy()
  })

  it('backs out with the cross', () => {
    setPrefs({ confirm: true })
    const onPost = renderButton()
    fireEvent.click(screen.getByRole('button', { name: 'Post' }))
    expect(screen.getByText('Post this comment?')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByRole('button', { name: 'Post' })).toBeTruthy()
    expect(onPost).not.toHaveBeenCalled()
  })

  it('disarms on Escape', () => {
    setPrefs({ confirm: true })
    const onPost = renderButton()
    fireEvent.click(screen.getByRole('button', { name: 'Post' }))
    fireEvent.keyDown(screen.getByRole('button', { name: 'Confirm post' }), { key: 'Escape' })
    expect(screen.getByRole('button', { name: 'Post' })).toBeTruthy()
    expect(onPost).not.toHaveBeenCalled()
  })
})

describe('postCommentDraft', () => {
  const draft = { id: 'd1', projectId: 1, taskId: 2, bodyText: 'Hi' } as BotsCommentDraft
  const bots = {
    queueCommentDraft: vi.fn(async () => ({ ok: true as const, value: draft })),
    postCommentDraft: vi.fn(async () => ({ ok: true as const, value: draft }))
  }

  beforeEach(() => {
    bots.queueCommentDraft.mockClear()
    bots.postCommentDraft.mockClear()
    Object.defineProperty(window, 'api', { value: { bots }, configurable: true })
  })

  it('queues instead of posting in timed release, carrying the reassign', async () => {
    setPrefs({ mode: 'fixed' })
    await postCommentDraft(draft, { id: 'd1' }, { userId: 9, name: 'Milli' })
    expect(bots.postCommentDraft).not.toHaveBeenCalled()
    expect(bots.queueCommentDraft).toHaveBeenCalledWith({
      id: 'd1',
      edit: undefined,
      reassignTo: 9,
      reassignName: 'Milli'
    })
  })

  it('posts straight away when instant', async () => {
    setPrefs({})
    await postCommentDraft(draft, { id: 'd1' })
    expect(bots.postCommentDraft).toHaveBeenCalledWith({ id: 'd1' })
    expect(bots.queueCommentDraft).not.toHaveBeenCalled()
  })
})
