import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  repos: [] as { id: string; path: string }[],
  fetchRepos: vi.fn(),
  fetchWorktrees: vi.fn()
}))
vi.mock('@/store', () => ({ useAppStore: { getState: () => state } }))

import { syncSiteSetupProject } from './use-site-setup-project-sync'

const add = vi.fn()

beforeEach(() => {
  state.repos = []
  state.fetchRepos.mockReset().mockResolvedValue(undefined)
  state.fetchWorktrees.mockReset().mockResolvedValue(undefined)
  add.mockReset()
  ;(globalThis as unknown as { window: unknown }).window = { api: { repos: { add } } }
})

describe('syncSiteSetupProject', () => {
  it('only refetches when the clone already registered the project', async () => {
    state.repos = [{ id: 'r1', path: '/sites/flex' }]
    await syncSiteSetupProject('/sites/flex')
    expect(add).not.toHaveBeenCalled()
    expect(state.fetchWorktrees).toHaveBeenCalledWith('r1')
  })

  it('adds a missing checkout as a folder when it is not a git repo', async () => {
    add
      .mockResolvedValueOnce({ error: 'Not a valid git repository' })
      .mockResolvedValueOnce({ repo: { id: 'r2', path: '/sites/plain' } })
    await syncSiteSetupProject('/sites/plain')
    expect(add).toHaveBeenNthCalledWith(1, { path: '/sites/plain', kind: 'git' })
    expect(add).toHaveBeenNthCalledWith(2, { path: '/sites/plain', kind: 'folder' })
    expect(state.fetchRepos).toHaveBeenCalledTimes(2)
    expect(state.fetchWorktrees).toHaveBeenCalledWith('r2')
  })

  it('gives up quietly when the folder cannot be added', async () => {
    add.mockResolvedValueOnce({ error: 'Path does not exist' })
    await syncSiteSetupProject('/gone')
    expect(add).toHaveBeenCalledTimes(1)
    expect(state.fetchWorktrees).not.toHaveBeenCalled()
  })
})
