// The request_folders agent op: list, create, rename, move and delete folders of saved requests.
import { ProjectToolAgentInputError, optionalText } from '../../shared/project-tool-agent-input'
import {
  deleteRequestFolderChanges,
  relocateRequestFolder,
  type RequestFolderChanges
} from '../../shared/request-folder-changes'
import {
  buildRequestTree,
  findRequestTreeFolder,
  isWithinRequestFolder,
  normalizeRequestFolder,
  requestFolderName,
  requestFolderParent,
  type RequestTreeFolder
} from '../../shared/request-folders'
import type { AgentArgs, AgentContext } from './project-tool-agent-context'

const ACTIONS = ['list', 'create', 'rename', 'move', 'delete'] as const
type Action = (typeof ACTIONS)[number]

function fail(message: string): never {
  throw new ProjectToolAgentInputError(message)
}

function folderPath(args: AgentArgs, key: string): string {
  const value = args[key]
  if (value !== undefined && value !== null && typeof value !== 'string') {
    return fail(`'${key}' must be a folder path like "Red61/Events".`)
  }
  return normalizeRequestFolder(typeof value === 'string' ? value : '')
}

function existingFolder(tree: RequestTreeFolder, path: string): RequestTreeFolder {
  const folder = path ? findRequestTreeFolder(tree, path) : null
  return folder ?? fail(`No folder '${path}'. request_folders with action "list" shows them.`)
}

function lastOrder(siblings: readonly { order?: number }[]): number {
  return Math.max(-1, ...siblings.map((item) => item.order ?? -1))
}

function describeTree(folder: RequestTreeFolder): Record<string, unknown>[] {
  return folder.folders.flatMap((child) => [
    { path: child.path, requests: child.requests.length },
    ...describeTree(child)
  ])
}

export function requestFolders(ctx: AgentContext, args: AgentArgs): unknown {
  const action = (optionalText(args, 'action') || 'list') as Action
  if (!ACTIONS.includes(action)) {
    return fail(`'action' must be one of ${ACTIONS.join(', ')}.`)
  }
  const requests = ctx.deps.data.list(ctx.projectId, 'requests')
  const folders = ctx.deps.data.list(ctx.projectId, 'request-folders')
  const tree = buildRequestTree(requests, folders)
  if (action === 'list') {
    return { folders: describeTree(tree), top_level_requests: tree.requests.length }
  }
  const path = folderPath(args, 'path')
  if (!path) {
    return fail('\'path\' is required (the folder, e.g. "Red61/Events").')
  }
  if (action === 'create') {
    if (findRequestTreeFolder(tree, path)) {
      return { path, created: false }
    }
    const siblings = findRequestTreeFolder(tree, requestFolderParent(path))?.folders ?? []
    ctx.deps.data.save(ctx.projectId, 'request-folders', {
      projectId: ctx.projectId,
      path,
      order: lastOrder(siblings) + 1
    })
    return { path, created: true }
  }
  existingFolder(tree, path)
  if (action === 'delete') {
    const changes = deleteRequestFolderChanges(requests, folders, path, ctx.now)
    write(ctx, changes)
    return { deleted: path, requests_moved_to: requestFolderParent(path) || '(top level)' }
  }
  const to = relocationTarget(args, action, path)
  if (findRequestTreeFolder(tree, to)) {
    return fail(`A folder '${to}' already exists.`)
  }
  const parent = requestFolderParent(to)
  const order =
    parent === requestFolderParent(path)
      ? undefined
      : lastOrder(findRequestTreeFolder(tree, parent)?.folders ?? []) + 1
  write(ctx, relocateRequestFolder(requests, folders, ctx.projectId, path, to, order, ctx.now))
  return { from: path, to }
}

function relocationTarget(args: AgentArgs, action: 'rename' | 'move', path: string): string {
  if (action === 'rename') {
    const name = folderPath(args, 'name')
    if (!name || name.includes('/')) {
      return fail("'name' is required: the folder's new name, without slashes.")
    }
    const parent = requestFolderParent(path)
    return parent ? `${parent}/${name}` : name
  }
  // "" (or leaving 'to' out) moves the folder to the top level.
  const into = folderPath(args, 'to')
  if (into && isWithinRequestFolder(into, path)) {
    return fail('A folder cannot move into itself.')
  }
  return into ? `${into}/${requestFolderName(path)}` : requestFolderName(path)
}

function write(ctx: AgentContext, changes: RequestFolderChanges): void {
  for (const request of changes.requests) {
    ctx.deps.data.save(ctx.projectId, 'requests', request)
  }
  for (const folder of changes.folders) {
    ctx.deps.data.save(ctx.projectId, 'request-folders', folder)
  }
  for (const id of changes.deleteFolderIds) {
    ctx.deps.data.remove(ctx.projectId, 'request-folders', id)
  }
}
