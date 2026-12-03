// Record changes for moving, renaming and deleting request folders; the caller writes them.
import {
  isWithinRequestFolder,
  moveRequestFolderPath,
  normalizeRequestFolder,
  requestFolderParent
} from './request-folders'
import type { RequestFolder, SavedRequest } from './requests-types'

export type RequestFolderChanges = {
  requests: SavedRequest[]
  folders: (Omit<RequestFolder, 'id'> & { id?: string })[]
  deleteFolderIds: string[]
}

export function requestInFolder(
  request: SavedRequest,
  folder: string,
  order: number | undefined,
  now: number
): SavedRequest {
  const { folder: _folder, order: _order, ...rest } = request
  const kept = order ?? request.order
  return {
    ...rest,
    ...(folder ? { folder } : {}),
    ...(kept === undefined ? {} : { order: kept }),
    updatedAt: now
  }
}

/** Moves everything in `from` (requests, subfolders) to `to`; `order` places the folder itself. */
export function relocateRequestFolder(
  requests: readonly SavedRequest[],
  folders: readonly RequestFolder[],
  projectId: string,
  from: string,
  to: string,
  order: number | undefined,
  now: number
): RequestFolderChanges {
  const changes: RequestFolderChanges = { requests: [], folders: [], deleteFolderIds: [] }
  for (const request of requests) {
    const folder = normalizeRequestFolder(request.folder)
    if (from !== to && folder && isWithinRequestFolder(folder, from)) {
      changes.requests.push(
        requestInFolder(request, moveRequestFolderPath(folder, from, to), undefined, now)
      )
    }
  }
  let ownRecord = false
  for (const record of folders) {
    const path = normalizeRequestFolder(record.path)
    if (!isWithinRequestFolder(path, from)) {
      continue
    }
    ownRecord ||= path === from
    const next = { ...record, path: moveRequestFolderPath(path, from, to) }
    if (path === from && order !== undefined) {
      next.order = order
    }
    if (next.path !== record.path || next.order !== record.order) {
      changes.folders.push(next)
    }
  }
  if (!ownRecord && order !== undefined) {
    changes.folders.push({ projectId, path: to, order })
  }
  return changes
}

/** Drops the folder and its subfolders; their requests move up to the folder's parent. */
export function deleteRequestFolderChanges(
  requests: readonly SavedRequest[],
  folders: readonly RequestFolder[],
  path: string,
  now: number
): RequestFolderChanges {
  const parent = requestFolderParent(path)
  return {
    requests: requests
      .filter((request) => {
        const folder = normalizeRequestFolder(request.folder)
        return folder !== '' && isWithinRequestFolder(folder, path)
      })
      .map((request) => requestInFolder(request, parent, undefined, now)),
    folders: [],
    deleteFolderIds: folders
      .filter((record) => isWithinRequestFolder(normalizeRequestFolder(record.path), path))
      .map((record) => record.id)
  }
}

/** The next order value at the end of a folder's requests. */
export function nextRequestOrder(requests: readonly SavedRequest[], folder: string): number {
  const inFolder = requests.filter((request) => normalizeRequestFolder(request.folder) === folder)
  return Math.max(-1, ...inFolder.map((request) => request.order ?? -1)) + 1
}
