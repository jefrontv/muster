// Writes sidebar tree changes (moves, new folders, renames, deletes) to the project's records.
import { toast } from 'sonner'
import {
  deleteRequestFolderChanges,
  relocateRequestFolder,
  requestInFolder,
  type RequestFolderChanges
} from '../../../../shared/request-folder-changes'
import {
  findRequestTreeFolder,
  normalizeRequestFolder,
  requestFolderParent,
  type RequestTreeFolder
} from '../../../../shared/request-folders'
import type { RequestFolder, SavedRequest } from '../../../../shared/requests-types'
import type { TreeMove } from './request-tree-drop'

async function check(
  result: Promise<{ ok: true } | { ok: false; message: string }>
): Promise<void> {
  const outcome = await result
  if (!outcome.ok) {
    toast.error(outcome.message)
  }
}

async function writeChanges(projectId: string, changes: RequestFolderChanges): Promise<void> {
  const api = window.api.projectToolData
  await Promise.all([
    ...changes.requests.map((request) => check(api.save(projectId, 'requests', request))),
    ...changes.folders.map((folder) => check(api.save(projectId, 'request-folders', folder))),
    ...changes.deleteFolderIds.map((id) => check(api.delete(projectId, 'request-folders', id)))
  ])
}

export async function applyTreeMove(
  projectId: string,
  move: TreeMove,
  requests: readonly SavedRequest[],
  folders: readonly RequestFolder[]
): Promise<void> {
  const now = Date.now()
  await Promise.all(
    move.requests.map((update) =>
      check(
        window.api.projectToolData.save(
          projectId,
          'requests',
          requestInFolder(update.request, update.folder, update.order, now)
        )
      )
    )
  )
  for (const update of move.folders) {
    await writeChanges(
      projectId,
      relocateRequestFolder(requests, folders, projectId, update.from, update.to, update.order, now)
    )
  }
}

export async function createRequestFolder(
  projectId: string,
  tree: RequestTreeFolder,
  parent: string,
  name: string
): Promise<string | null> {
  const path = normalizeRequestFolder(parent ? `${parent}/${name}` : name)
  if (!path || findRequestTreeFolder(tree, path)) {
    return path || null
  }
  const siblings = findRequestTreeFolder(tree, parent)?.folders ?? []
  const last = Math.max(-1, ...siblings.map((folder) => folder.order ?? -1))
  await check(
    window.api.projectToolData.save(projectId, 'request-folders', {
      projectId,
      path,
      order: last + 1
    })
  )
  return path
}

export async function renameRequestFolder(
  projectId: string,
  requests: readonly SavedRequest[],
  folders: readonly RequestFolder[],
  path: string,
  name: string
): Promise<void> {
  const parent = requestFolderParent(path)
  const to = normalizeRequestFolder(parent ? `${parent}/${name}` : name)
  if (to && to !== path) {
    await writeChanges(
      projectId,
      relocateRequestFolder(requests, folders, projectId, path, to, undefined, Date.now())
    )
  }
}

export async function deleteRequestFolder(
  projectId: string,
  requests: readonly SavedRequest[],
  folders: readonly RequestFolder[],
  path: string
): Promise<void> {
  await writeChanges(projectId, deleteRequestFolderChanges(requests, folders, path, Date.now()))
}

export async function moveRequestToFolder(
  projectId: string,
  tree: RequestTreeFolder,
  request: SavedRequest,
  folder: string
): Promise<void> {
  const siblings = findRequestTreeFolder(tree, folder)?.requests ?? []
  const last = Math.max(-1, ...siblings.map((item) => item.order ?? -1))
  await check(
    window.api.projectToolData.save(
      projectId,
      'requests',
      requestInFolder(request, folder, last + 1, Date.now())
    )
  )
}
