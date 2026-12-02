import { createStore, type StoreApi } from 'zustand/vanilla'
import { describe, expect, it, vi } from 'vitest'
import { createEditorSlice } from './editor'
import { createTabsSlice } from './tabs'
import { createProjectToolTabsSlice } from './project-tool-tabs'
import { buildEditorSessionData } from '@/lib/workspace-session'
import type { AppState } from '../types'
import type { WorkspaceSessionState } from '../../../../shared/types'

function createTestStore(): StoreApi<AppState> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return createStore<any>()((...args: any[]) => ({
    activeWorktreeId: 'wt-1',
    tabsByWorktree: {},
    browserTabsByWorktree: {},
    activeBrowserTabId: null,
    activeBrowserTabIdByWorktree: {},
    repos: [{ id: 'repo-1', path: '/repo' }],
    worktreesByRepo: { 'repo-1': [{ id: 'wt-1', repoId: 'repo-1', path: '/repo' }] },
    folderWorkspaces: [],
    projectGroups: [],
    recordFeatureInteraction: vi.fn(),
    ...createTabsSlice(...(args as Parameters<typeof createTabsSlice>)),
    ...createEditorSlice(...(args as Parameters<typeof createEditorSlice>)),
    ...createProjectToolTabsSlice(...(args as Parameters<typeof createProjectToolTabsSlice>))
  })) as unknown as StoreApi<AppState>
}

function toolTabs(store: StoreApi<AppState>, contentType: 'requests' | 'lighthouse') {
  return (store.getState().unifiedTabsByWorktree['wt-1'] ?? []).filter(
    (tab) => tab.contentType === contentType
  )
}

describe('project tool tabs', () => {
  it('opens an agent tab in the background with a ready dot that clears on activation', () => {
    const store = createTestStore()
    const mine = store.getState().openRequestTab('wt-1')
    const agent = store.getState().openRequestTab('wt-1', { background: true })
    expect(store.getState().activeFileId).toBe(mine)
    const [, agentTab] = toolTabs(store, 'requests')
    expect(agentTab.entityId).toBe(agent)
    expect(agentTab.attention).toBe('ready')
    store.getState().activateTab(agentTab.id)
    expect(toolTabs(store, 'requests')[1].attention).toBeUndefined()
  })

  it('names a background tab before it is viewed', () => {
    const store = createTestStore()
    store.getState().openRequestTab('wt-1')
    const id = store.getState().openRequestTab('wt-1', {
      requestId: 'req-1',
      label: 'List users',
      background: true
    })
    expect(store.getState().openFiles.find((f) => f.id === id)?.relativePath).toBe('List users')
    expect(toolTabs(store, 'requests')[1].label).toBe('List users')
    store
      .getState()
      .openRequestTab('wt-1', { requestId: 'req-1', label: 'Renamed', background: true })
    expect(toolTabs(store, 'requests')[1].label).toBe('Renamed')
  })

  it('detaches a Requests tab from its saved request', () => {
    const store = createTestStore()
    const id = store.getState().openRequestTab('wt-1', { requestId: 'req-1' })
    store.getState().updateProjectToolTab(id, { requestId: null })
    const file = store.getState().openFiles.find((f) => f.id === id)
    expect(file?.toolTab).toEqual({ kind: 'requests' })
  })

  it('opens a new Requests tab on every call without a request id', () => {
    const store = createTestStore()
    const first = store.getState().openRequestTab('wt-1')
    const second = store.getState().openRequestTab('wt-1')

    expect(first).not.toBe(second)
    expect(store.getState().openFiles.find((f) => f.id === second)).toMatchObject({
      mode: 'requests',
      relativePath: 'New request',
      toolTab: { kind: 'requests' }
    })
    expect(toolTabs(store, 'requests')).toHaveLength(2)
    expect(store.getState().activeFileId).toBe(second)
    expect(store.getState().activeTabType).toBe('editor')
  })

  it('focuses the tab already showing a saved request', () => {
    const store = createTestStore()
    const id = store.getState().openRequestTab('wt-1', { requestId: 'req-1' })
    store.getState().openLighthouseTab('wt-1')
    expect(store.getState().openRequestTab('wt-1', { requestId: 'req-1' })).toBe(id)
    expect(store.getState().activeFileId).toBe(id)
    expect(toolTabs(store, 'requests')).toHaveLength(1)
  })

  it('opens a Lighthouse tab with a URL and retitles it in place', () => {
    const store = createTestStore()
    const id = store.getState().openLighthouseTab('wt-1', { url: 'https://example.com' })
    store.getState().updateProjectToolTab(id, { runId: 'run-1', label: 'example.com' })

    expect(store.getState().openFiles.find((f) => f.id === id)).toMatchObject({
      mode: 'lighthouse',
      relativePath: 'example.com',
      toolTab: { kind: 'lighthouse', url: 'https://example.com', runId: 'run-1' }
    })
    expect(toolTabs(store, 'lighthouse')[0]?.label).toBe('example.com')
  })

  it('survives a session round trip', () => {
    const store = createTestStore()
    const requestId = store.getState().openRequestTab('wt-1', { requestId: 'req-1' })
    const lighthouseId = store.getState().openLighthouseTab('wt-1', { runId: 'run-1' })
    const state = store.getState()
    const session = buildEditorSessionData(
      state.openFiles,
      {},
      {},
      state.activeFileIdByWorktree,
      state.activeTabTypeByWorktree
    )
    expect(session.openFilesByWorktree?.['wt-1']).toHaveLength(2)

    const restored = createTestStore()
    restored.getState().hydrateEditorSession(session as unknown as WorkspaceSessionState)
    const files = restored.getState().openFiles
    expect(files.find((f) => f.id === requestId)).toMatchObject({
      mode: 'requests',
      toolTab: { kind: 'requests', requestId: 'req-1' }
    })
    expect(files.find((f) => f.id === lighthouseId)).toMatchObject({
      mode: 'lighthouse',
      toolTab: { kind: 'lighthouse', runId: 'run-1' }
    })
    expect(restored.getState().activeFileId).toBe(lighthouseId)
  })
})
