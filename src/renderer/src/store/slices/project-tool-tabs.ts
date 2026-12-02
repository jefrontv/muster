// Store actions that open Requests and Lighthouse tabs, for the + menu and agent bridges alike.
import type { StateCreator } from 'zustand'
import type { AppState } from '../types'
import type { ProjectToolTabState } from '../../../../shared/project-tool-tab-types'
import { openWorkspaceEditorItem } from './editor'
import {
  buildProjectToolTabFile,
  buildProjectToolTabId,
  defaultProjectToolTabLabel,
  isProjectToolTabMode
} from './project-tool-tab-files'

export type OpenRequestTabOptions = {
  /** A saved request; an open tab already showing it is focused instead. */
  requestId?: string
  /** The tab sends once when it opens, for agent demos. */
  autoSend?: boolean
  /** An open Requests tab to focus instead of opening a new one. */
  fileId?: string
  targetGroupId?: string
}

export type OpenLighthouseTabOptions = {
  /** A stored run; an open tab already showing it is focused instead. */
  runId?: string
  /** URL to prefill when no run is given. */
  url?: string
  targetGroupId?: string
}

export type ProjectToolTabPatch = {
  requestId?: string
  autoSend?: boolean
  runId?: string
  url?: string
  label?: string
}

export type ProjectToolTabsSlice = {
  /** Opens a Requests tab and returns its file id; without a requestId it is always a new tab. */
  openRequestTab: (worktreeId: string, options?: OpenRequestTabOptions) => string
  /** Opens a Lighthouse tab and returns its file id; without a runId it is always a new tab. */
  openLighthouseTab: (worktreeId: string, options?: OpenLighthouseTabOptions) => string
  /** Points a tool tab at another request or run, or retitles it, without taking focus. */
  updateProjectToolTab: (fileId: string, patch: ProjectToolTabPatch) => void
}

function findToolTabFile(
  state: AppState,
  worktreeId: string,
  matches: (toolTab: ProjectToolTabState) => boolean
): string | null {
  const file = state.openFiles.find(
    (candidate) =>
      candidate.worktreeId === worktreeId && candidate.toolTab && matches(candidate.toolTab)
  )
  return file?.id ?? null
}

function applyPatch(toolTab: ProjectToolTabState, patch: ProjectToolTabPatch): ProjectToolTabState {
  if (toolTab.kind === 'requests') {
    return {
      ...toolTab,
      ...(patch.requestId !== undefined ? { requestId: patch.requestId } : {}),
      ...(patch.autoSend !== undefined ? { autoSend: patch.autoSend } : {})
    }
  }
  return {
    ...toolTab,
    ...(patch.runId !== undefined ? { runId: patch.runId } : {}),
    ...(patch.url !== undefined ? { url: patch.url } : {})
  }
}

export const createProjectToolTabsSlice: StateCreator<AppState, [], [], ProjectToolTabsSlice> = (
  set,
  get
) => {
  function openToolTab(
    worktreeId: string,
    toolTab: ProjectToolTabState,
    existingId: string | null,
    targetGroupId: string | undefined
  ): string {
    const id = existingId ?? buildProjectToolTabId(worktreeId, toolTab.kind)
    set((s) => ({
      openFiles: existingId
        ? s.openFiles
        : [
            ...s.openFiles,
            buildProjectToolTabFile(
              id,
              worktreeId,
              toolTab,
              defaultProjectToolTabLabel(toolTab.kind)
            )
          ],
      activeFileId: id,
      activeTabType: 'editor',
      activeFileIdByWorktree: { ...s.activeFileIdByWorktree, [worktreeId]: id },
      activeTabTypeByWorktree: { ...s.activeTabTypeByWorktree, [worktreeId]: 'editor' }
    }))
    const label =
      get().openFiles.find((f) => f.id === id)?.relativePath ??
      defaultProjectToolTabLabel(toolTab.kind)
    openWorkspaceEditorItem(get(), id, worktreeId, label, toolTab.kind, false, targetGroupId)
    return id
  }

  return {
    openRequestTab: (worktreeId, options) => {
      const requestId = options?.requestId
      const reuseId =
        options?.fileId &&
        get().openFiles.some((f) => f.id === options.fileId && f.toolTab?.kind === 'requests')
          ? options.fileId
          : null
      const existingId =
        reuseId ??
        (requestId
          ? findToolTabFile(
              get(),
              worktreeId,
              (t) => t.kind === 'requests' && t.requestId === requestId
            )
          : null)
      const id = openToolTab(
        worktreeId,
        {
          kind: 'requests',
          ...(requestId ? { requestId } : {}),
          ...(options?.autoSend ? { autoSend: true } : {})
        },
        existingId,
        options?.targetGroupId
      )
      if (existingId && options?.autoSend) {
        get().updateProjectToolTab(existingId, { autoSend: true })
      }
      return id
    },

    openLighthouseTab: (worktreeId, options) => {
      const runId = options?.runId
      const existingId = runId
        ? findToolTabFile(get(), worktreeId, (t) => t.kind === 'lighthouse' && t.runId === runId)
        : null
      return openToolTab(
        worktreeId,
        {
          kind: 'lighthouse',
          ...(runId ? { runId } : {}),
          ...(options?.url ? { url: options.url } : {})
        },
        existingId,
        options?.targetGroupId
      )
    },

    updateProjectToolTab: (fileId, patch) => {
      const file = get().openFiles.find((f) => f.id === fileId)
      if (!file?.toolTab || !isProjectToolTabMode(file.mode)) {
        return
      }
      const toolTab = applyPatch(file.toolTab, patch)
      const label = patch.label?.trim() || file.relativePath
      set((s) => ({
        openFiles: s.openFiles.map((f) =>
          f.id === fileId ? { ...f, toolTab, relativePath: label } : f
        )
      }))
      if (label === file.relativePath) {
        return
      }
      const state = get()
      for (const tab of state.unifiedTabsByWorktree[file.worktreeId] ?? []) {
        if (tab.entityId === fileId) {
          state.setTabLabel(tab.id, label)
        }
      }
    }
  }
}
