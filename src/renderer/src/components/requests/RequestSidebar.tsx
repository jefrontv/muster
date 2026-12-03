// Saved requests (in folders) and recent history for the project, inside the Requests tab.
import type React from 'react'
import { useState } from 'react'
import { FileUp, FolderPlus } from 'lucide-react'
import { translate } from '@/i18n/i18n'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import type {
  RequestFolder,
  RequestHistoryEntry,
  SavedRequest
} from '../../../../shared/requests-types'
import {
  WORKTREE_SIDEBAR_RESIZE_HANDLE_CLASS_NAME,
  WORKTREE_SIDEBAR_RESIZE_HANDLE_LINE_CLASS_NAME
} from '../sidebar/sidebar-resize-handle-style'
import { RequestHistoryRow } from './RequestHistoryRow'
import { RequestMethodTag } from './RequestMethodTag'
import { RequestSavedTree, RequestTreeRootDrop, TREE_ROW } from './RequestSavedTree'
import { useRequestSidebarWidth } from './use-request-sidebar-width'

const HISTORY_SHOWN = 50

type Props = {
  projectId: string | null
  saved: readonly SavedRequest[]
  folders: readonly RequestFolder[]
  history: readonly RequestHistoryEntry[]
  currentRequestId: string | null
  onOpenSaved: (request: SavedRequest) => void
  onOpenHistory: (entry: RequestHistoryEntry) => void
  onRename: (request: SavedRequest, name: string) => void
  onDelete: (request: SavedRequest) => void
  onImportHttp: () => void
}

function SectionLabel({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <div className="px-2 pt-3 pb-1 text-[11px] font-semibold tracking-[0.05em] text-muted-foreground uppercase">
      {children}
    </div>
  )
}

function HeaderButton(props: {
  label: string
  onClick: () => void
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button size="icon-xs" variant="ghost" aria-label={props.label} onClick={props.onClick}>
          {props.children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{props.label}</TooltipContent>
    </Tooltip>
  )
}

export function RequestSidebar(props: Props): React.JSX.Element {
  const { containerRef, width, isResizing, separatorProps } = useRequestSidebarWidth()
  const [renamingFolder, setRenamingFolder] = useState<string | null>(null)
  const recent = [...props.history].sort((a, b) => b.sentAt - a.sentAt).slice(0, HISTORY_SHOWN)
  const empty = props.saved.length === 0 && props.folders.length === 0
  return (
    <div
      ref={containerRef}
      style={{ width }}
      className="relative flex h-full shrink-0 flex-col border-r border-border"
    >
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-1.5 pb-2 scrollbar-sleek">
        <RequestSavedTree
          projectId={props.projectId}
          requests={props.saved}
          folders={props.folders}
          currentRequestId={props.currentRequestId}
          renamingFolder={renamingFolder}
          onRenamingFolderChange={setRenamingFolder}
          onOpen={props.onOpenSaved}
          onRename={props.onRename}
          onDelete={props.onDelete}
        >
          {({ newFolder }) => (
            <RequestTreeRootDrop>
              <div className="flex items-center justify-between pr-1">
                <SectionLabel>
                  {translate('auto.components.requests.RequestSidebar.saved', 'Saved')}
                </SectionLabel>
                <div className="flex items-center pt-2">
                  <HeaderButton
                    label={translate(
                      'auto.components.requests.RequestSidebar.importHttp',
                      'Import .http file'
                    )}
                    onClick={props.onImportHttp}
                  >
                    <FileUp />
                  </HeaderButton>
                  <HeaderButton
                    label={translate(
                      'auto.components.requests.RequestSavedTree.newFolder',
                      'New folder'
                    )}
                    onClick={() => newFolder('')}
                  >
                    <FolderPlus />
                  </HeaderButton>
                </div>
              </div>
              {empty ? (
                <p className="px-2 pb-1 text-xs text-muted-foreground">
                  {translate(
                    'auto.components.requests.RequestSidebar.noSaved',
                    'Saved requests show up here.'
                  )}
                </p>
              ) : null}
            </RequestTreeRootDrop>
          )}
        </RequestSavedTree>
        <SectionLabel>
          {translate('auto.components.requests.RequestSidebar.recent', 'Recent')}
        </SectionLabel>
        {recent.length === 0 ? (
          <p className="px-2 text-xs text-muted-foreground">
            {translate('auto.components.requests.RequestSidebar.noRecent', 'Nothing sent yet.')}
          </p>
        ) : (
          recent.map((entry) => (
            <RequestHistoryRow
              key={entry.id}
              entry={entry}
              rowClassName={cn(TREE_ROW, 'px-2')}
              method={<RequestMethodTag method={entry.method} />}
              onOpen={() => props.onOpenHistory(entry)}
            />
          ))
        )}
      </div>
      <div
        {...separatorProps}
        className={cn(
          WORKTREE_SIDEBAR_RESIZE_HANDLE_CLASS_NAME,
          'outline-none',
          isResizing && 'bg-ring/10'
        )}
      >
        <div className={WORKTREE_SIDEBAR_RESIZE_HANDLE_LINE_CLASS_NAME} />
      </div>
    </div>
  )
}
