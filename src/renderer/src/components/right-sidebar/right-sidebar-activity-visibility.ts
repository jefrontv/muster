import type { ActivityBarItem } from './activity-bar-buttons'

type RightSidebarActivityVisibilityState = {
  isFolder: boolean
  isFolderWorkspace: boolean
  isSshRepo: boolean
  hasSite: boolean
  /** A folder project with a repo inside it that Source Control can use. */
  nestedSourceControl?: boolean
  /** The experimental Pages setting is on. */
  pagesEnabled?: boolean
}

export function getVisibleRightSidebarActivityItems(
  items: ActivityBarItem[],
  {
    isFolder,
    isFolderWorkspace,
    isSshRepo,
    hasSite,
    nestedSourceControl = false,
    pagesEnabled = false
  }: RightSidebarActivityVisibilityState
): ActivityBarItem[] {
  return items.filter((item) => {
    if (item.gitOnly && isFolder) {
      return item.id === 'source-control' && nestedSourceControl && !isFolderWorkspace
    }
    if (item.folderOnly && !isFolderWorkspace) {
      return false
    }
    if (item.sshOnly && !isSshRepo) {
      return false
    }
    if (item.siteOnly && !hasSite) {
      return false
    }
    if (item.pagesOnly && !pagesEnabled) {
      return false
    }
    return true
  })
}
