import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { FolderWorkspace, Repo } from '../../shared/types'
import type { IFilesystemProvider } from '../providers/types'
import {
  lighthouseWorkspaceTarget,
  writeLighthouseReportsToWorkspace
} from './lighthouse-workspace-report'

const repo = { id: 'repo1', path: '/r', connectionId: 'ssh-1' } as Repo
const folder = { id: 'f1', folderPath: '/home/me/site', connectionId: null } as FolderWorkspace
const lookup = {
  getRepo: (id: string) => (id === 'repo1' ? repo : undefined),
  getFolderWorkspace: (id: string) => (id === 'f1' ? folder : undefined)
}

let dir: string | null = null
afterEach(() => {
  if (dir) {
    rmSync(dir, { recursive: true, force: true })
  }
})

describe('lighthouseWorkspaceTarget', () => {
  it('resolves git worktrees, folder workspaces and unknown ids', () => {
    expect(lighthouseWorkspaceTarget('repo1::/srv/app', lookup)).toEqual({
      root: '/srv/app',
      connectionId: 'ssh-1'
    })
    expect(lighthouseWorkspaceTarget('folder:f1', lookup)).toEqual({
      root: '/home/me/site',
      connectionId: null
    })
    expect(lighthouseWorkspaceTarget('folder:missing', lookup)).toBeNull()
    expect(lighthouseWorkspaceTarget('other::/x', lookup)).toBeNull()
  })
})

describe('writeLighthouseReportsToWorkspace', () => {
  const files = [
    { name: 'r.json', content: '{}' },
    { name: 'r.html', content: '<html>' }
  ]

  it('writes locally into lighthouse-reports/', async () => {
    dir = mkdtempSync(join(tmpdir(), 'lighthouse-ws-'))
    const paths = await writeLighthouseReportsToWorkspace(
      { root: dir, connectionId: null },
      files,
      () => {
        throw new Error('no ssh')
      }
    )
    expect(paths).toEqual([
      join(dir, 'lighthouse-reports', 'r.json'),
      join(dir, 'lighthouse-reports', 'r.html')
    ])
    expect(readFileSync(paths[1], 'utf8')).toBe('<html>')
  })

  it('writes through the SSH provider with POSIX paths', async () => {
    const provider = { createDir: vi.fn(async () => {}), writeFile: vi.fn(async () => {}) }
    const paths = await writeLighthouseReportsToWorkspace(
      { root: '/srv/app', connectionId: 'ssh-1' },
      files,
      () => provider as unknown as IFilesystemProvider
    )
    expect(provider.createDir).toHaveBeenCalledWith('/srv/app/lighthouse-reports')
    expect(provider.writeFile).toHaveBeenCalledWith('/srv/app/lighthouse-reports/r.json', '{}')
    expect(paths).toEqual([
      '/srv/app/lighthouse-reports/r.json',
      '/srv/app/lighthouse-reports/r.html'
    ])
  })
})
