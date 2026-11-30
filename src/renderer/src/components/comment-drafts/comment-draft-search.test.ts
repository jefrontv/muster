import { describe, expect, it } from 'vitest'
import type { BotsCommentDraft } from '../../../../shared/bots-comment-draft-types'
import { filterCommentDrafts } from './comment-draft-search'

const draft = (id: string, taskId: number, bodyText: string) =>
  ({ id, taskId, bodyText, botName: 'claude-code' }) as BotsCommentDraft

describe('filterCommentDrafts', () => {
  const drafts = [draft('a', 1, 'Fixed the footer links'), draft('b', 2, 'Hero image cropping')]
  const tasks = {
    1: { title: 'Menu links', taskNumber: 87, projectName: 'Trans Tank' },
    2: { title: 'Homepage', taskNumber: 12, projectName: 'Ownworld' }
  }

  it('matches every word across task, project and comment, ignoring case', () => {
    expect(filterCommentDrafts(drafts, tasks, 'trans FOOTER').map((d) => d.id)).toEqual(['a'])
    expect(filterCommentDrafts(drafts, tasks, '#12').map((d) => d.id)).toEqual(['b'])
    expect(filterCommentDrafts(drafts, tasks, 'footer ownworld')).toEqual([])
  })

  it('returns everything for a blank query', () => {
    expect(filterCommentDrafts(drafts, tasks, '   ')).toBe(drafts)
  })
})
