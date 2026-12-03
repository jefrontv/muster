// Saved requests as folders and rows, with drag and drop to reorder and move them.
import type React from 'react'
import { useMemo, useState } from 'react'
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragMoveEvent,
  type DragStartEvent
} from '@dnd-kit/core'
import { Folder } from 'lucide-react'
import { translate } from '@/i18n/i18n'
import { useConfirmationDialog } from '@/components/confirmation-dialog'
import { cn } from '@/lib/utils'
import {
  allRequestFolderPaths,
  buildRequestTree,
  normalizeRequestFolder
} from '../../../../shared/request-folders'
import { RequestMethodTag } from './RequestMethodTag'
import {
  FolderChildren,
  type Drop,
  type RequestTreeProps,
  type TreeContext
} from './RequestTreeRows'
import {
  applyTreeMove,
  createRequestFolder,
  deleteRequestFolder,
  moveRequestToFolder,
  renameRequestFolder
} from './request-tree-actions'
import { planTreeDrop, type TreeDragItem, type TreeDropPosition } from './request-tree-drop'
import { useCollapsedRequestFolders } from './use-collapsed-request-folders'

type Props = RequestTreeProps

function dropPosition(event: DragMoveEvent, overIsFolder: boolean): TreeDropPosition {
  const rect = event.over?.rect
  const start = event.activatorEvent as PointerEvent | undefined
  if (!rect || !start) {
    return 'into'
  }
  const ratio = (start.clientY + event.delta.y - rect.top) / Math.max(1, rect.height)
  if (!overIsFolder) {
    return ratio < 0.5 ? 'before' : 'after'
  }
  return ratio < 0.3 ? 'before' : ratio > 0.7 ? 'after' : 'into'
}

/** The top-level drop zone, e.g. the Saved heading: dropping here moves to the top level. */
export function RequestTreeRootDrop({
  children
}: {
  children: React.ReactNode
}): React.JSX.Element {
  const drop = useDroppable({ id: 'folder:', data: { kind: 'folder', path: '' } })
  return (
    <div
      ref={drop.setNodeRef}
      className={cn('rounded-md', drop.isOver && 'bg-accent ring-1 ring-ring/50')}
    >
      {children}
    </div>
  )
}

export function RequestSavedTree({
  children,
  ...props
}: Props & {
  children?: (actions: { newFolder: (parent: string) => void }) => React.ReactNode
}): React.JSX.Element {
  const tree = useMemo(
    () => buildRequestTree(props.requests, props.folders),
    [props.requests, props.folders]
  )
  const folderPaths = useMemo(() => allRequestFolderPaths(tree), [tree])
  const { collapsed, toggle } = useCollapsedRequestFolders(props.projectId)
  const confirm = useConfirmationDialog()
  const [dragging, setDragging] = useState<TreeDragItem | null>(null)
  const [drop, setDrop] = useState<Drop | null>(null)
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }))
  const projectId = props.projectId

  const ctx: TreeContext = {
    tree,
    folderPaths,
    drop,
    props,
    collapsed,
    toggle,
    onMoveRequest: (request, folder) => {
      if (projectId) {
        void moveRequestToFolder(projectId, tree, request, folder)
      }
    },
    onNewFolder: (parent) => void newFolder(parent),
    onRenameFolder: (path, name) => {
      props.onRenamingFolderChange(null)
      if (projectId) {
        void renameRequestFolder(projectId, props.requests, props.folders, path, name)
      }
    },
    onDeleteFolder: (path) => {
      void (async () => {
        const ok = await confirm({
          title: translate(
            'auto.components.requests.RequestSavedTree.deleteTitle',
            'Delete folder?'
          ),
          description: translate(
            'auto.components.requests.RequestSavedTree.deleteBody',
            'Its requests move up a level. Nothing else is deleted.'
          ),
          confirmLabel: translate('auto.components.requests.RequestSidebar.delete', 'Delete'),
          confirmVariant: 'destructive'
        })
        if (ok && projectId) {
          await deleteRequestFolder(projectId, props.requests, props.folders, path)
        }
      })()
    }
  }

  async function newFolder(parent: string): Promise<void> {
    if (!projectId) {
      return
    }
    const base = translate('auto.components.requests.RequestSavedTree.newFolder', 'New folder')
    const taken = new Set(folderPaths)
    let name = base
    for (let n = 2; taken.has(normalizeRequestFolder(parent ? `${parent}/${name}` : name)); n++) {
      name = `${base} ${n}`
    }
    const path = await createRequestFolder(projectId, tree, parent, name)
    if (parent && collapsed.has(parent)) {
      toggle(parent)
    }
    props.onRenamingFolderChange(path)
  }

  const onDragStart = (event: DragStartEvent): void => {
    setDragging((event.active.data.current as TreeDragItem | undefined) ?? null)
  }
  const onDragMove = (event: DragMoveEvent): void => {
    const over = event.over
    if (!over || over.id === event.active.id) {
      setDrop(null)
      return
    }
    const id = String(over.id)
    const position = id === 'folder:' ? 'into' : dropPosition(event, id.startsWith('folder:'))
    setDrop((current) =>
      current?.id === id && current.position === position ? current : { id, position }
    )
  }
  const onDragEnd = (event: DragEndEvent): void => {
    const item = event.active.data.current as TreeDragItem | undefined
    const overData = event.over?.data.current as TreeDragItem | undefined
    const position = drop?.position ?? 'into'
    setDragging(null)
    setDrop(null)
    if (!item || !overData || !projectId) {
      return
    }
    const move = planTreeDrop(
      tree,
      item,
      overData.kind === 'request'
        ? {
            kind: 'request',
            request: overData.request,
            position: position === 'before' ? 'before' : 'after'
          }
        : { kind: 'folder', path: overData.path, position }
    )
    if (move) {
      void applyTreeMove(projectId, move, props.requests, props.folders)
    }
  }

  return (
    <DndContext
      sensors={sensors}
      onDragStart={onDragStart}
      onDragMove={onDragMove}
      onDragEnd={onDragEnd}
      onDragCancel={() => {
        setDragging(null)
        setDrop(null)
      }}
    >
      {children?.({ newFolder: (parent) => void newFolder(parent) })}
      <FolderChildren folder={tree} depth={0} ctx={ctx} />
      <DragOverlay dropAnimation={null}>
        {dragging ? (
          <div className="flex h-7 items-center gap-1.5 rounded-md border border-border bg-popover px-2 text-xs shadow-lg">
            {dragging.kind === 'request' ? (
              <>
                <RequestMethodTag method={dragging.request.method} className="w-auto" />
                <span className="truncate">{dragging.request.name}</span>
              </>
            ) : (
              <>
                <Folder className="size-3.5 text-muted-foreground" />
                <span className="truncate">{dragging.path.split('/').pop()}</span>
              </>
            )}
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  )
}

export { TREE_ROW } from './RequestTreeRows'
