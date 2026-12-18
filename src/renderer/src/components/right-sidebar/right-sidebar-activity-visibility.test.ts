import { describe, expect, it } from 'vitest'
import { Files } from 'lucide-react'
import type { ActivityBarItem } from './activity-bar-buttons'
import { getVisibleRightSidebarActivityItems } from './right-sidebar-activity-visibility'

const items: ActivityBarItem[] = [
  { id: 'explorer', icon: Files, title: 'Explorer', shortcut: '' },
  {
    id: 'workspaces',
    icon: Files,
    title: 'Workspaces',
    shortcut: '',
    folderOnly: true
  },
  {
    id: 'pr-checks',
    icon: Files,
    title: 'PR checks',
    shortcut: '',
    folderOnly: true
  },
  {
    id: 'source-control',
    icon: Files,
    title: 'Source control',
    shortcut: '',
    gitOnly: true
  },
  { id: 'ports', icon: Files, title: 'Ports', shortcut: '', sshOnly: true },
  { id: 'site', icon: Files, title: 'Site', shortcut: '', siteOnly: true }
]

describe('getVisibleRightSidebarActivityItems', () => {
  it('shows ports only for SSH repos', () => {
    expect(
      getVisibleRightSidebarActivityItems(items, {
        isFolder: false,
        isFolderWorkspace: false,
        isSshRepo: false,
        hasSite: false
      }).map((item) => item.id)
    ).toEqual(['explorer', 'source-control'])

    expect(
      getVisibleRightSidebarActivityItems(items, {
        isFolder: false,
        isFolderWorkspace: false,
        isSshRepo: true,
        hasSite: false
      }).map((item) => item.id)
    ).toEqual(['explorer', 'source-control', 'ports'])
  })

  it('shows Site only when the active project resolves to a site', () => {
    expect(
      getVisibleRightSidebarActivityItems(items, {
        isFolder: false,
        isFolderWorkspace: false,
        isSshRepo: false,
        hasSite: true
      }).map((item) => item.id)
    ).toEqual(['explorer', 'source-control', 'site'])
  })

  it('shows Workspaces only for folder workspaces and hides git tabs for all folder scopes', () => {
    expect(
      getVisibleRightSidebarActivityItems(items, {
        isFolder: true,
        isFolderWorkspace: true,
        isSshRepo: true,
        hasSite: false
      }).map((item) => item.id)
    ).toEqual(['explorer', 'workspaces', 'pr-checks', 'ports'])

    expect(
      getVisibleRightSidebarActivityItems(items, {
        isFolder: true,
        isFolderWorkspace: false,
        isSshRepo: true,
        hasSite: false
      }).map((item) => item.id)
    ).toEqual(['explorer', 'ports'])
  })
})

describe('comment drafts tab', () => {
  const drafts: ActivityBarItem = {
    id: 'comment-drafts',
    icon: Files,
    title: 'Comment drafts',
    shortcut: ''
  }
  const base = { isFolder: false, isFolderWorkspace: false, isSshRepo: false, hasSite: false }

  // Always shown so queueing the last draft doesn't yank the tab away.
  it('shows with no drafts waiting', () => {
    expect(getVisibleRightSidebarActivityItems([drafts], base)).toEqual([drafts])
  })
})

describe('source control for a repo inside a folder project', () => {
  const ids = (state: Parameters<typeof getVisibleRightSidebarActivityItems>[1]) =>
    getVisibleRightSidebarActivityItems(items, state).map((item) => item.id)

  it('shows Source Control on a folder project once a nested repo is known', () => {
    const base = { isFolder: true, isFolderWorkspace: false, isSshRepo: false, hasSite: false }
    expect(ids(base)).not.toContain('source-control')
    expect(ids({ ...base, nestedSourceControl: true })).toContain('source-control')
  })

  it('keeps it hidden in a folder workspace', () => {
    expect(
      ids({
        isFolder: true,
        isFolderWorkspace: true,
        isSshRepo: false,
        hasSite: false,
        nestedSourceControl: true
      })
    ).not.toContain('source-control')
  })
})
