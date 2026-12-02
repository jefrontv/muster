import { describe, expect, it } from 'vitest'
import { resolveProjectToolCaller, type ProjectToolWorkspaces } from './project-tool-agent-caller'

const WORKSPACES: ProjectToolWorkspaces = {
  repos: [
    { id: 'site', path: '/work/site' },
    { id: 'other', path: '/work/other' }
  ],
  worktrees: [
    { id: 'site::/work/site', path: '/work/site' },
    { id: 'site::/work/site/.worktrees/feature', path: '/work/site/.worktrees/feature' }
  ],
  folderWorkspaces: [
    { id: 'notes', projectGroupId: 'group-1', folderPath: '/docs/notes' },
    { id: 'gone', projectGroupId: 'group-2', folderPath: '/docs/gone', isArchived: true }
  ]
}

describe('resolveProjectToolCaller', () => {
  it("trusts the terminal's worktree id when it names a known project", () => {
    expect(
      resolveProjectToolCaller({ cwd: '/anywhere', worktreeId: 'other::/work/other' }, WORKSPACES)
    ).toEqual({ projectId: 'repo:other', worktreeId: 'other::/work/other' })
  })

  it('picks the deepest worktree holding cwd', () => {
    expect(
      resolveProjectToolCaller(
        { cwd: '/work/site/.worktrees/feature/src', worktreeId: null },
        WORKSPACES
      )
    ).toEqual({ projectId: 'repo:site', worktreeId: 'site::/work/site/.worktrees/feature' })
  })

  it('maps folder workspaces to their project group', () => {
    expect(
      resolveProjectToolCaller({ cwd: '/docs/notes/a', worktreeId: null }, WORKSPACES)
    ).toEqual({
      projectId: 'group:group-1',
      worktreeId: 'folder:notes'
    })
    expect(resolveProjectToolCaller({ cwd: '/docs/gone', worktreeId: null }, WORKSPACES)).toEqual({
      projectId: null,
      worktreeId: null
    })
  })

  it('falls back to the repo when no worktree was listed, and to nothing outside projects', () => {
    expect(
      resolveProjectToolCaller({ cwd: '/work/other/x', worktreeId: 'stale::id' }, WORKSPACES)
    ).toEqual({ projectId: 'repo:other', worktreeId: null })
    expect(
      resolveProjectToolCaller({ cwd: '/work/sitemap', worktreeId: null }, WORKSPACES)
    ).toEqual({
      projectId: null,
      worktreeId: null
    })
  })
})
