import { describe, expect, it } from 'vitest'
import type { ActiveCollabProject } from '../../../shared/activecollab-types'
import { splitProjectName, suggestProjects } from './activecollab-project-match'

const project = (id: number, name: string, openTaskCount = 1): ActiveCollabProject =>
  ({ id, name, openTaskCount, isCompleted: false }) as ActiveCollabProject

describe('splitProjectName', () => {
  it('splits a job number prefix', () => {
    expect(splitProjectName('30462 - Ownworld 2026')).toEqual({
      number: '30462',
      title: 'Ownworld 2026'
    })
    expect(splitProjectName('Flick’s Maintenance')).toEqual({
      number: null,
      title: 'Flick’s Maintenance'
    })
  })
})

describe('suggestProjects', () => {
  const all = [
    project(1, '30462 - Ownworld 2026', 129),
    project(2, '29000 - Ownworld 2024', 3),
    project(3, '30602 - Solene On Market'),
    project(4, '2 Dev Portal')
  ]
  it('ranks by shared words from the repo folder', () => {
    expect(suggestProjects(all, 'ownworld-2026').map((p) => p.id)).toEqual([1, 2])
  })
  it('ignores folder noise and gives nothing for no match', () => {
    expect(suggestProjects(all, 'app-public')).toEqual([])
    expect(suggestProjects(all, null)).toEqual([])
  })
})
