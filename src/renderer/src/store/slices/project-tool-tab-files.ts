// Open-file records behind Requests and Lighthouse tabs: virtual editor tabs with a synthetic id.
import { translate } from '@/i18n/i18n'
import { createBrowserUuid } from '@/lib/browser-uuid'
import type { PersistedOpenFile } from '../../../../shared/types'
import type {
  ProjectToolTabKind,
  ProjectToolTabState
} from '../../../../shared/project-tool-tab-types'
import type { OpenFile } from './editor'

export function isProjectToolTabMode(mode: OpenFile['mode']): mode is ProjectToolTabKind {
  return mode === 'requests' || mode === 'lighthouse'
}

export function buildProjectToolTabId(worktreeId: string, kind: ProjectToolTabKind): string {
  return `${worktreeId}::${kind}::${createBrowserUuid()}`
}

export function defaultProjectToolTabLabel(kind: ProjectToolTabKind): string {
  return kind === 'requests'
    ? translate('auto.store.slices.projectToolTabs.requestLabel', 'New request')
    : translate('auto.store.slices.projectToolTabs.lighthouseLabel', 'Lighthouse test')
}

export function buildProjectToolTabFile(
  id: string,
  worktreeId: string,
  toolTab: ProjectToolTabState,
  label: string
): OpenFile {
  return {
    id,
    filePath: id,
    relativePath: label,
    worktreeId,
    language: 'plaintext',
    isDirty: false,
    mode: toolTab.kind,
    toolTab
  }
}

/** Restores a persisted tool tab, or null when the entry is not one. */
export function restoreProjectToolTabFile(
  persisted: PersistedOpenFile,
  worktreeId: string
): OpenFile | null {
  if (!persisted.toolTab) {
    return null
  }
  return buildProjectToolTabFile(
    persisted.filePath,
    worktreeId,
    persisted.toolTab,
    persisted.relativePath || defaultProjectToolTabLabel(persisted.toolTab.kind)
  )
}
