import { describe, expect, it } from 'vitest'
import type { QueuedCommentDraft } from '../../shared/comment-draft-release'
import { goneBotDraftIds } from './queued-bot-draft-prune'

const entry = (draftId: string, kind?: 'comment' | 'task'): QueuedCommentDraft => ({
  draftId,
  ...(kind ? { kind } : {}),
  version: 1,
  projectId: 1,
  taskId: 2,
  preview: 'x',
  spacing: 'stagger',
  minutes: 5,
  actionedAt: 0,
  releaseAt: 0
})

describe('goneBotDraftIds', () => {
  it('returns only bot comment drafts the Bots server no longer has waiting', () => {
    const entries = [
      entry('bot-1'),
      entry('bot-2'),
      entry('agent-abc'),
      entry('task-draft-1', 'task')
    ]
    expect(goneBotDraftIds(entries, new Set(['bot-1']))).toEqual(['bot-2'])
  })
})
