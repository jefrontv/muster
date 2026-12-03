// Folder and request rows of the saved-requests tree, with their menus and drop lines.
import type React from 'react'
import { useState } from 'react'
import { useDraggable, useDroppable } from '@dnd-kit/core'
import { ChevronRight, Folder, MoreHorizontal } from 'lucide-react'
import { translate } from '@/i18n/i18n'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { normalizeRequestFolder, type RequestTreeFolder } from '../../../../shared/request-folders'
import type { RequestFolder, SavedRequest } from '../../../../shared/requests-types'
import { RequestMethodTag } from './RequestMethodTag'
import type { TreeDragItem, TreeDropPosition } from './request-tree-drop'

export const TREE_ROW =
  'group relative flex h-7 w-full items-center gap-1 rounded-md pr-1 text-left text-xs hover:bg-accent'
const INDENT_PX = 12
const BASE_PAD_PX = 8

export type Drop = { id: string; position: TreeDropPosition }

export type RequestTreeProps = {
  projectId: string | null
  requests: readonly SavedRequest[]
  folders: readonly RequestFolder[]
  currentRequestId: string | null
  /** Folder whose name field is open, e.g. right after "New folder". */
  renamingFolder: string | null
  onRenamingFolderChange: (path: string | null) => void
  onOpen: (request: SavedRequest) => void
  onRename: (request: SavedRequest, name: string) => void
  onDelete: (request: SavedRequest) => void
}

function DropLine({
  position
}: {
  position: TreeDropPosition | undefined
}): React.JSX.Element | null {
  if (position === 'before' || position === 'after') {
    return (
      <span
        aria-hidden
        className={cn(
          'pointer-events-none absolute inset-x-1 h-0.5 rounded-full bg-ring',
          position === 'before' ? '-top-px' : '-bottom-px'
        )}
      />
    )
  }
  return null
}

function NameInput(props: {
  initial: string
  onCommit: (name: string) => void
  onCancel: () => void
  indent: number
}): React.JSX.Element {
  const [name, setName] = useState(props.initial)
  const commit = (): void => {
    if (name.trim() && name.trim() !== props.initial) {
      props.onCommit(name.trim())
    } else {
      props.onCancel()
    }
  }
  return (
    <div style={{ paddingLeft: props.indent }} className="pr-1">
      <Input
        autoFocus
        value={name}
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => setName(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            commit()
          } else if (event.key === 'Escape') {
            props.onCancel()
          }
        }}
        className="h-7 text-xs md:text-xs"
      />
    </div>
  )
}

function RowMenu({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          size="icon-xs"
          variant="ghost"
          className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 aria-expanded:opacity-100"
          aria-label={translate(
            'auto.components.requests.RequestSidebar.actions',
            'Request actions'
          )}
        >
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">{children}</DropdownMenuContent>
    </DropdownMenu>
  )
}

function MoveToMenu(props: {
  folders: string[]
  current: string
  onMove: (folder: string) => void
}): React.JSX.Element {
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        {translate('auto.components.requests.RequestSavedTree.moveTo', 'Move to')}
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="scrollbar-sleek max-h-72 overflow-y-auto">
        <DropdownMenuItem disabled={props.current === ''} onSelect={() => props.onMove('')}>
          {translate('auto.components.requests.RequestSavedTree.topLevel', 'Top level')}
        </DropdownMenuItem>
        {props.folders.map((folder) => (
          <DropdownMenuItem
            key={folder}
            disabled={folder === props.current}
            onSelect={() => props.onMove(folder)}
          >
            {folder}
          </DropdownMenuItem>
        ))}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  )
}

function useTreeNode(id: string, data: TreeDragItem) {
  const drag = useDraggable({ id, data })
  const drop = useDroppable({ id, data })
  return {
    ref: (node: HTMLElement | null) => {
      drag.setNodeRef(node)
      drop.setNodeRef(node)
    },
    dragProps: { ...drag.attributes, ...drag.listeners },
    dragging: drag.isDragging
  }
}

export type TreeContext = {
  tree: RequestTreeFolder
  folderPaths: string[]
  drop: Drop | null
  props: RequestTreeProps
  collapsed: Set<string>
  toggle: (path: string) => void
  onMoveRequest: (request: SavedRequest, folder: string) => void
  onNewFolder: (parent: string) => void
  onDeleteFolder: (path: string) => void
  onRenameFolder: (path: string, name: string) => void
}

function RequestRow({
  request,
  depth,
  ctx
}: {
  request: SavedRequest
  depth: number
  ctx: TreeContext
}): React.JSX.Element {
  const [renaming, setRenaming] = useState(false)
  const id = `request:${request.id}`
  const node = useTreeNode(id, { kind: 'request', request })
  const indent = BASE_PAD_PX + depth * INDENT_PX
  if (renaming) {
    return (
      <NameInput
        initial={request.name}
        indent={indent - BASE_PAD_PX}
        onCommit={(name) => {
          setRenaming(false)
          ctx.props.onRename(request, name)
        }}
        onCancel={() => setRenaming(false)}
      />
    )
  }
  const current = request.id === ctx.props.currentRequestId
  return (
    <div
      ref={node.ref}
      data-current={current || undefined}
      className={cn(TREE_ROW, current && 'bg-accent', node.dragging && 'opacity-40')}
      style={{ paddingLeft: indent }}
    >
      <DropLine position={ctx.drop?.id === id ? ctx.drop.position : undefined} />
      <button
        type="button"
        className="flex min-w-0 flex-1 items-center gap-1"
        onClick={() => ctx.props.onOpen(request)}
        {...node.dragProps}
      >
        <RequestMethodTag method={request.method} />
        <span className="truncate">{request.name}</span>
      </button>
      <RowMenu>
        <DropdownMenuItem onSelect={() => setRenaming(true)}>
          {translate('auto.components.requests.RequestSidebar.rename', 'Rename')}
        </DropdownMenuItem>
        <MoveToMenu
          folders={ctx.folderPaths}
          current={normalizeRequestFolder(request.folder)}
          onMove={(folder) => ctx.onMoveRequest(request, folder)}
        />
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={() => ctx.props.onDelete(request)}>
          {translate('auto.components.requests.RequestSidebar.delete', 'Delete')}
        </DropdownMenuItem>
      </RowMenu>
    </div>
  )
}

function FolderRow({
  folder,
  depth,
  ctx
}: {
  folder: RequestTreeFolder
  depth: number
  ctx: TreeContext
}): React.JSX.Element {
  const id = `folder:${folder.path}`
  const node = useTreeNode(id, { kind: 'folder', path: folder.path })
  const open = !ctx.collapsed.has(folder.path)
  const indent = BASE_PAD_PX + depth * INDENT_PX
  const position = ctx.drop?.id === id ? ctx.drop.position : undefined
  const renaming = ctx.props.renamingFolder === folder.path
  return (
    <div>
      {renaming ? (
        <NameInput
          initial={folder.name}
          indent={indent - BASE_PAD_PX}
          onCommit={(name) => ctx.onRenameFolder(folder.path, name)}
          onCancel={() => ctx.props.onRenamingFolderChange(null)}
        />
      ) : (
        <div
          ref={node.ref}
          className={cn(
            TREE_ROW,
            position === 'into' && 'bg-accent ring-1 ring-ring/50',
            node.dragging && 'opacity-40'
          )}
          style={{ paddingLeft: indent }}
        >
          <DropLine position={position} />
          <button
            type="button"
            aria-expanded={open}
            className="flex min-w-0 flex-1 items-center gap-1.5"
            onClick={() => ctx.toggle(folder.path)}
            {...node.dragProps}
          >
            <ChevronRight
              className={cn(
                'size-3.5 shrink-0 text-muted-foreground transition-transform',
                open && 'rotate-90'
              )}
            />
            <Folder className="size-3.5 shrink-0 text-muted-foreground" />
            <span className="truncate">{folder.name}</span>
            <span className="text-2xs text-muted-foreground tabular-nums">
              {folder.requests.length || null}
            </span>
          </button>
          <RowMenu>
            <DropdownMenuItem onSelect={() => ctx.onNewFolder(folder.path)}>
              {translate(
                'auto.components.requests.RequestSavedTree.newSubfolder',
                'New folder inside'
              )}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => ctx.props.onRenamingFolderChange(folder.path)}>
              {translate('auto.components.requests.RequestSidebar.rename', 'Rename')}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => ctx.onDeleteFolder(folder.path)}
            >
              {translate('auto.components.requests.RequestSidebar.delete', 'Delete')}
            </DropdownMenuItem>
          </RowMenu>
        </div>
      )}
      {open ? <FolderChildren folder={folder} depth={depth + 1} ctx={ctx} /> : null}
    </div>
  )
}

export function FolderChildren({
  folder,
  depth,
  ctx
}: {
  folder: RequestTreeFolder
  depth: number
  ctx: TreeContext
}): React.JSX.Element {
  return (
    <>
      {folder.folders.map((child) => (
        <FolderRow key={child.path} folder={child} depth={depth} ctx={ctx} />
      ))}
      {folder.requests.map((request) => (
        <RequestRow key={request.id} request={request} depth={depth} ctx={ctx} />
      ))}
    </>
  )
}
