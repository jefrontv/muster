import { useCallback } from 'react'
import { toast } from 'sonner'
import { normalizeGitSubpath } from '../../../../shared/source-control-root'
import type { Repo } from '../../../../shared/types'
import { translate } from '@/i18n/i18n'
import { useAppStore } from '@/store'
import type { TreeNode } from './file-explorer-types'
import { canUseNestedSourceControlRepo, isNestedRepoRoot } from './source-control-nested-repo-scan'

export type NestedSourceControlFolderAction = {
  canUse: (node: TreeNode) => boolean
  use: (node: TreeNode) => void
}

/** Files right-click: point a folder project's Source Control at one of its subfolders. */
export function useNestedSourceControlFolderAction(
  repo: Repo | null | undefined
): NestedSourceControlFolderAction {
  const updateRepo = useAppStore((s) => s.updateRepo)
  const setRightSidebarTab = useAppStore((s) => s.setRightSidebarTab)
  const canUse = useCallback(
    (node: TreeNode) =>
      node.isDirectory &&
      canUseNestedSourceControlRepo(repo) &&
      Boolean(normalizeGitSubpath(node.relativePath)),
    [repo]
  )
  const use = useCallback(
    (node: TreeNode) => {
      const subpath = normalizeGitSubpath(node.relativePath)
      if (!canUseNestedSourceControlRepo(repo) || !subpath) {
        return
      }
      void (async () => {
        if (!(await isNestedRepoRoot(repo, node.path))) {
          toast.error(
            translate(
              'auto.components.right.sidebar.SourceControlNestedRepo.not_repo',
              '{{value0}} is not a git repo.',
              { value0: node.name }
            )
          )
          return
        }
        if (await updateRepo(repo.id, { gitSubpath: subpath })) {
          setRightSidebarTab('source-control')
        }
      })()
    },
    [repo, setRightSidebarTab, updateRepo]
  )
  return { canUse, use }
}
