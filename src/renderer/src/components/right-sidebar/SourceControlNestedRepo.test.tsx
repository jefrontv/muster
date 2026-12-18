// @vitest-environment happy-dom

import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Repo } from '../../../../shared/types'
import { SourceControlNestedRepoGate } from './SourceControlNestedRepo'
import { _resetNestedSourceControlScans } from './source-control-nested-repo-scan'

const updateRepo = vi.fn(async () => true)
const state = vi.hoisted(() => ({ repo: null as Repo | null }))

vi.mock('@/store', () => ({
  useAppStore: (selector: (s: Record<string, unknown>) => unknown) =>
    selector({
      activeWorktreeId: 'wt-1',
      getKnownWorktreeById: () => ({ id: 'wt-1', repoId: 'repo-1', path: '/sites/hub' }),
      updateRepo
    })
}))

vi.mock('@/store/selectors', () => ({
  useRepoById: () => state.repo
}))

const scanNested = vi.fn()
let container: HTMLDivElement
let root: Root

function folderRepo(gitSubpath?: string): Repo {
  return {
    id: 'repo-1',
    path: '/sites/hub',
    displayName: 'hub',
    badgeColor: '#000',
    addedAt: 0,
    kind: 'folder',
    ...(gitSubpath === undefined ? {} : { gitSubpath })
  }
}

function scanResult(paths: string[]) {
  return {
    selectedPath: '/sites/hub',
    selectedPathKind: 'non_git_folder',
    repos: paths.map((path) => ({ path, displayName: path, depth: 1 })),
    truncated: false,
    timedOut: false,
    stopped: false,
    durationMs: 1,
    maxDepth: 6,
    maxRepos: 10,
    timeoutMs: 5000
  }
}

async function render(): Promise<void> {
  await act(async () => {
    root.render(
      <SourceControlNestedRepoGate>
        <div data-testid="source-control">panel</div>
      </SourceControlNestedRepoGate>
    )
  })
  await act(async () => {
    await Promise.resolve()
  })
}

beforeEach(() => {
  _resetNestedSourceControlScans()
  updateRepo.mockClear()
  scanNested.mockReset()
  ;(window as unknown as { api: unknown }).api = { projectGroups: { scanNested } }
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

describe('SourceControlNestedRepoGate', () => {
  it('uses the only repo found straight away', async () => {
    state.repo = folderRepo()
    scanNested.mockResolvedValue(scanResult(['/sites/hub/app/public/wp-content/themes/efront']))
    await render()
    expect(updateRepo).toHaveBeenCalledWith('repo-1', {
      gitSubpath: 'app/public/wp-content/themes/efront'
    })
  })

  it('lists several repos to pick from', async () => {
    state.repo = folderRepo()
    scanNested.mockResolvedValue(scanResult(['/sites/hub/theme-a', '/sites/hub/theme-b']))
    await render()
    expect(updateRepo).not.toHaveBeenCalled()
    expect(container.textContent).toContain('theme-a')
    expect(container.textContent).toContain('theme-b')
    expect(container.querySelector('[data-testid="source-control"]')).toBeNull()
  })

  it('explains how to pick one when none is found', async () => {
    state.repo = folderRepo()
    scanNested.mockResolvedValue(scanResult([]))
    await render()
    expect(container.textContent).toContain('No git repo found')
  })

  it('shows the panel under the chosen repo and skips the scan once opted out', async () => {
    state.repo = folderRepo('wp-content/themes/efront')
    scanNested.mockResolvedValue(scanResult([]))
    await render()
    expect(container.textContent).toContain('wp-content/themes/efront')
    expect(container.querySelector('[data-testid="source-control"]')).not.toBeNull()

    _resetNestedSourceControlScans()
    scanNested.mockClear()
    state.repo = folderRepo('')
    await render()
    expect(scanNested).not.toHaveBeenCalled()
  })
})
