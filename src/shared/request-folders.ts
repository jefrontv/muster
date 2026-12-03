// Folder paths and ordering for saved requests, shared by the sidebar, agents and the CLI.
import type { RequestFolder, SavedRequest } from './requests-types'

export const REQUEST_FOLDER_MAX_CHARS = 160

/** Trims each segment and drops empty ones: " Red61 / Events/ " becomes "Red61/Events". */
export function normalizeRequestFolder(raw: string | null | undefined): string {
  return (raw ?? '')
    .split('/')
    .map((segment) => segment.trim())
    .filter(Boolean)
    .join('/')
    .slice(0, REQUEST_FOLDER_MAX_CHARS)
}

export function requestFolderName(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1)
}

export function requestFolderParent(path: string): string {
  const slash = path.lastIndexOf('/')
  return slash < 0 ? '' : path.slice(0, slash)
}

export function isWithinRequestFolder(path: string, folder: string): boolean {
  return folder === '' || path === folder || path.startsWith(`${folder}/`)
}

/** Rewrites a path that sits in `from` so it sits in `to` instead. */
export function moveRequestFolderPath(path: string, from: string, to: string): string {
  if (path === from) {
    return to
  }
  return path.startsWith(`${from}/`) ? `${to}${path.slice(from.length)}` : path
}

/** An order value between two neighbours, so a move rewrites one record. */
export function orderBetween(before: number | undefined, after: number | undefined): number {
  if (before === undefined && after === undefined) {
    return 0
  }
  if (before === undefined) {
    return (after as number) - 1
  }
  if (after === undefined) {
    return before + 1
  }
  return (before + after) / 2
}

export type RequestTreeFolder = {
  path: string
  name: string
  order: number | undefined
  /** Set when the folder has its own record (empty folders, custom order). */
  recordId: string | null
  folders: RequestTreeFolder[]
  requests: SavedRequest[]
}

function byOrderThenName<T>(name: (item: T) => string, order: (item: T) => number | undefined) {
  return (a: T, b: T): number => {
    const left = order(a) ?? Number.POSITIVE_INFINITY
    const right = order(b) ?? Number.POSITIVE_INFINITY
    return left !== right ? left - right : name(a).localeCompare(name(b))
  }
}

export function buildRequestTree(
  requests: readonly SavedRequest[],
  folders: readonly RequestFolder[]
): RequestTreeFolder {
  const root: RequestTreeFolder = {
    path: '',
    name: '',
    order: undefined,
    recordId: null,
    folders: [],
    requests: []
  }
  const byPath = new Map<string, RequestTreeFolder>([['', root]])
  const records = new Map(folders.map((folder) => [normalizeRequestFolder(folder.path), folder]))
  const ensure = (path: string): RequestTreeFolder => {
    const existing = byPath.get(path)
    if (existing) {
      return existing
    }
    const record = records.get(path)
    const node: RequestTreeFolder = {
      path,
      name: requestFolderName(path),
      order: record?.order,
      recordId: record?.id ?? null,
      folders: [],
      requests: []
    }
    byPath.set(path, node)
    ensure(requestFolderParent(path)).folders.push(node)
    return node
  }
  for (const path of records.keys()) {
    if (path) {
      ensure(path)
    }
  }
  for (const request of requests) {
    ensure(normalizeRequestFolder(request.folder)).requests.push(request)
  }
  const sortFolders = byOrderThenName<RequestTreeFolder>(
    (folder) => folder.name,
    (folder) => folder.order
  )
  const sortRequests = byOrderThenName<SavedRequest>(
    (request) => request.name,
    (request) => request.order
  )
  for (const node of byPath.values()) {
    node.folders.sort(sortFolders)
    node.requests.sort(sortRequests)
  }
  return root
}

export function findRequestTreeFolder(
  root: RequestTreeFolder,
  path: string
): RequestTreeFolder | null {
  if (root.path === path) {
    return root
  }
  for (const child of root.folders) {
    const found = isWithinRequestFolder(path, child.path)
      ? findRequestTreeFolder(child, path)
      : null
    if (found) {
      return found
    }
  }
  return null
}

export function allRequestFolderPaths(root: RequestTreeFolder): string[] {
  return root.folders.flatMap((folder) => [folder.path, ...allRequestFolderPaths(folder)])
}
