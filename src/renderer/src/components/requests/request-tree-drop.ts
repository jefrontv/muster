// Works out what a drag in the saved-requests tree changes: which records move, and their new order.
import {
  findRequestTreeFolder,
  isWithinRequestFolder,
  normalizeRequestFolder,
  orderBetween,
  requestFolderName,
  requestFolderParent,
  type RequestTreeFolder
} from '../../../../shared/request-folders'
import type { SavedRequest } from '../../../../shared/requests-types'

export type TreeDragItem =
  | { kind: 'request'; request: SavedRequest }
  | { kind: 'folder'; path: string }

export type TreeDropPosition = 'before' | 'after' | 'into'

export type TreeDropTarget =
  | { kind: 'request'; request: SavedRequest; position: 'before' | 'after' }
  | { kind: 'folder'; path: string; position: TreeDropPosition }

export type TreeRequestUpdate = { request: SavedRequest; folder: string; order: number }
export type TreeFolderUpdate = { from: string; to: string; order: number | undefined }

export type TreeMove = { requests: TreeRequestUpdate[]; folders: TreeFolderUpdate[] }

type Ordered = { order?: number }

/** Orders for `items` with `moving` placed at `index`; renumbers only when some sibling has no order yet. */
function placeAt<T extends Ordered>(items: T[], moving: T, index: number): Map<T, number> {
  const result = new Map<T, number>()
  if (items.some((item) => item.order === undefined)) {
    const next = [...items.slice(0, index), moving, ...items.slice(index)]
    next.forEach((item, position) => result.set(item, position))
    return result
  }
  result.set(moving, orderBetween(items[index - 1]?.order, items[index]?.order))
  return result
}

function requestSiblings(tree: RequestTreeFolder, folder: string, skipId: string): SavedRequest[] {
  return (findRequestTreeFolder(tree, folder)?.requests ?? []).filter((r) => r.id !== skipId)
}

function moveRequest(
  tree: RequestTreeFolder,
  request: SavedRequest,
  folder: string,
  index: (siblings: SavedRequest[]) => number
): TreeMove {
  const siblings = requestSiblings(tree, folder, request.id)
  const placed = placeAt(siblings, request, index(siblings))
  return {
    requests: [...placed].map(([item, order]) => ({ request: item, folder, order })),
    folders: []
  }
}

function moveFolder(
  tree: RequestTreeFolder,
  from: string,
  parent: string,
  index: (siblings: RequestTreeFolder[]) => number
): TreeMove | null {
  if (isWithinRequestFolder(parent, from)) {
    return null
  }
  const to = normalizeRequestFolder(
    parent ? `${parent}/${requestFolderName(from)}` : requestFolderName(from)
  )
  const node = findRequestTreeFolder(tree, from)
  const siblings = (findRequestTreeFolder(tree, parent)?.folders ?? []).filter(
    (f) => f.path !== from
  )
  if (!node) {
    return null
  }
  const placed = placeAt(siblings, node, index(siblings))
  return {
    requests: [],
    folders: [...placed].map(([item, order]) => ({
      from: item.path,
      to: item === node ? to : item.path,
      order
    }))
  }
}

export function planTreeDrop(
  tree: RequestTreeFolder,
  item: TreeDragItem,
  target: TreeDropTarget
): TreeMove | null {
  if (item.kind === 'request') {
    if (target.kind === 'request') {
      if (target.request.id === item.request.id) {
        return null
      }
      const folder = normalizeRequestFolder(target.request.folder)
      return moveRequest(tree, item.request, folder, (siblings) => {
        const at = siblings.findIndex((r) => r.id === target.request.id)
        return target.position === 'before' ? at : at + 1
      })
    }
    if (target.position === 'into') {
      return moveRequest(tree, item.request, target.path, (siblings) => siblings.length)
    }
    // Dropped beside a folder row: join that folder's parent, after its own requests.
    return moveRequest(tree, item.request, requestFolderParent(target.path), (s) => s.length)
  }
  if (target.kind === 'request') {
    const parent = normalizeRequestFolder(target.request.folder)
    return moveFolder(tree, item.path, parent, (siblings) => siblings.length)
  }
  if (target.path === item.path) {
    return null
  }
  if (target.position === 'into') {
    return moveFolder(tree, item.path, target.path, (siblings) => siblings.length)
  }
  const parent = requestFolderParent(target.path)
  return moveFolder(tree, item.path, parent, (siblings) => {
    const at = siblings.findIndex((f) => f.path === target.path)
    return target.position === 'before' ? at : at + 1
  })
}
