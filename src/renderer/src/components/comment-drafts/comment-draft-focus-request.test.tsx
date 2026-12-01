// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { BotsCommentDraft } from '../../../../shared/bots-comment-draft-types'
import { CommentDraftList } from './CommentDraftList'
import {
  requestCommentDraftFocus,
  useCommentDraftFocusRequest
} from './comment-draft-focus-request'

vi.mock('../bots/BotsCommentDraftCard', () => ({
  BotsCommentDraftCard: ({ draft, expanded }: { draft: BotsCommentDraft; expanded: boolean }) => (
    <div data-testid={`card-${draft.id}`}>{expanded ? 'open' : 'closed'}</div>
  )
}))
vi.mock('./CommentDraftHeading', () => ({
  CommentDraftHeading: ({ draft }: { draft: BotsCommentDraft }) => <span>{draft.id}</span>
}))

function draft(id: string): BotsCommentDraft {
  return {
    id,
    projectId: 1,
    taskId: 2,
    bodyText: id,
    bodyHtml: id,
    queuedAt: 0
  } as BotsCommentDraft
}

function Probe(): React.JSX.Element {
  const request = useCommentDraftFocusRequest()
  return <span data-testid="request">{request?.id ?? 'none'}</span>
}

afterEach(() => {
  cleanup()
})

describe('comment draft focus request', () => {
  it('opens the requested row in the list and clears the request', () => {
    render(
      <>
        <CommentDraftList drafts={[draft('a'), draft('b')]} tasks={{}} />
        <Probe />
      </>
    )
    expect(screen.getByTestId('card-b').textContent).toBe('closed')
    act(() => {
      requestCommentDraftFocus('b')
    })
    expect(screen.getByTestId('card-b').textContent).toBe('open')
    expect(screen.getByTestId('card-a').textContent).toBe('closed')
    expect(screen.getByTestId('request').textContent).toBe('none')
  })

  it('waits for a list that holds the draft', () => {
    act(() => {
      requestCommentDraftFocus('later')
    })
    const view = render(
      <>
        <CommentDraftList drafts={[draft('a')]} tasks={{}} />
        <Probe />
      </>
    )
    expect(screen.getByTestId('request').textContent).toBe('later')
    view.rerender(
      <>
        <CommentDraftList drafts={[draft('a'), draft('later')]} tasks={{}} />
        <Probe />
      </>
    )
    expect(screen.getByTestId('card-later').textContent).toBe('open')
  })
})
