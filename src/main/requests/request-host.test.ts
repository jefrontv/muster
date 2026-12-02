import { describe, expect, it } from 'vitest'
import type { FolderWorkspace, ProjectGroup, Repo } from '../../shared/types'
import { resolveRequestConnectionId } from './request-host'

const store = {
  getRepos: () => [{ id: 'r1', connectionId: 'ssh-1' } as Repo, { id: 'r2' } as Repo],
  getFolderWorkspaces: () => [
    { id: 'f1', projectGroupId: 'g1' } as FolderWorkspace,
    { id: 'f2', projectGroupId: 'g1', connectionId: 'ssh-own' } as FolderWorkspace
  ],
  getProjectGroups: () => [{ id: 'g1', connectionId: 'ssh-group' } as ProjectGroup]
}

describe('resolveRequestConnectionId', () => {
  it('uses the repo connection for git worktrees', () => {
    expect(resolveRequestConnectionId(store, 'r1::/srv/site')).toBe('ssh-1')
    expect(resolveRequestConnectionId(store, 'r2::/Users/me/site')).toBeNull()
    expect(resolveRequestConnectionId(store, 'missing::/x')).toBeNull()
  })

  it('uses the folder workspace, then its group, for folder workspaces', () => {
    expect(resolveRequestConnectionId(store, 'folder:f2')).toBe('ssh-own')
    expect(resolveRequestConnectionId(store, 'folder:f1')).toBe('ssh-group')
    expect(resolveRequestConnectionId(store, 'folder:nope')).toBeNull()
  })

  it('treats no workspace as this computer', () => {
    expect(resolveRequestConnectionId(store, null)).toBeNull()
  })
})
