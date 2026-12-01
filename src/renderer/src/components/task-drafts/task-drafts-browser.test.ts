import { describe, expect, it, vi } from 'vitest'
import type { TaskDraft } from '../../../../shared/task-draft-types'

vi.mock('./TaskDraftCard', () => ({ TaskDraftCard: () => null }))
vi.mock('./TaskDraftHeading', () => ({ TaskDraftHeading: () => null, taskDraftTitle: () => '' }))

const { filterTaskDrafts } = await import('./TaskDraftsBrowser')

const draft = (over: Partial<TaskDraft>): TaskDraft =>
  ({ id: 'x', name: '', bodyText: '', labelNames: [], number: 1, ...over }) as TaskDraft

describe('filterTaskDrafts', () => {
  const drafts = [
    draft({ id: 'a', name: 'Hero spacing', labelNames: ['DESIGN'] }),
    draft({ id: 'b', name: 'Footer links', bodyText: 'Broken on mobile', number: 2 })
  ]

  it('matches name, description and labels', () => {
    expect(filterTaskDrafts(drafts, 'hero').map((d) => d.id)).toEqual(['a'])
    expect(filterTaskDrafts(drafts, 'MOBILE').map((d) => d.id)).toEqual(['b'])
    expect(filterTaskDrafts(drafts, 'design').map((d) => d.id)).toEqual(['a'])
  })

  it('keeps everything for a blank query', () => {
    expect(filterTaskDrafts(drafts, '  ')).toHaveLength(2)
  })
})
