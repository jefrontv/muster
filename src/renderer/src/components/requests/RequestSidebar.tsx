// Saved requests and recent history for the project, inside the Requests tab.
import type React from 'react'
import { useState } from 'react'
import { MoreHorizontal } from 'lucide-react'
import { translate } from '@/i18n/i18n'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import type { RequestHistoryEntry, SavedRequest } from '../../../../shared/requests-types'
import { statusTone, type StatusTone } from './request-response-view'

const HISTORY_SHOWN = 50

const TONE_TEXT: Record<StatusTone, string> = {
  success: 'text-status-success',
  attention: 'text-status-attention',
  danger: 'text-status-danger',
  info: 'text-status-info'
}

type Props = {
  saved: readonly SavedRequest[]
  history: readonly RequestHistoryEntry[]
  currentRequestId: string | null
  onOpenSaved: (request: SavedRequest) => void
  onOpenHistory: (entry: RequestHistoryEntry) => void
  onRename: (request: SavedRequest, name: string) => void
  onDelete: (request: SavedRequest) => void
}

function SectionLabel({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <div className="px-2 pt-3 pb-1 text-[11px] font-semibold tracking-[0.05em] text-muted-foreground uppercase">
      {children}
    </div>
  )
}

function MethodTag({ method }: { method: string }): React.JSX.Element {
  return <span className="w-11 shrink-0 font-mono text-[11px] text-muted-foreground">{method}</span>
}

const ROW =
  'group flex h-7 w-full items-center gap-1 rounded-md px-2 text-left text-xs hover:bg-accent'

function SavedRow(props: {
  request: SavedRequest
  current: boolean
  onOpen: () => void
  onRename: (name: string) => void
  onDelete: () => void
}): React.JSX.Element {
  const [renaming, setRenaming] = useState(false)
  const [name, setName] = useState(props.request.name)
  if (renaming) {
    const commit = (): void => {
      setRenaming(false)
      if (name.trim() && name.trim() !== props.request.name) {
        props.onRename(name.trim())
      }
    }
    return (
      <Input
        autoFocus
        value={name}
        onChange={(event) => setName(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            commit()
          } else if (event.key === 'Escape') {
            setRenaming(false)
          }
        }}
        className="h-7 text-xs md:text-xs"
      />
    )
  }
  return (
    <div
      data-current={props.current || undefined}
      className={cn(ROW, props.current && 'bg-accent')}
    >
      <button
        type="button"
        className="flex min-w-0 flex-1 items-center gap-1"
        onClick={props.onOpen}
      >
        <MethodTag method={props.request.method} />
        <span className="truncate">{props.request.name}</span>
      </button>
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
        <DropdownMenuContent align="end">
          <DropdownMenuItem
            onSelect={() => {
              setName(props.request.name)
              setRenaming(true)
            }}
          >
            {translate('auto.components.requests.RequestSidebar.rename', 'Rename')}
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onSelect={props.onDelete}>
            {translate('auto.components.requests.RequestSidebar.delete', 'Delete')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

function historyLabel(url: string): string {
  return url.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '')
}

export function RequestSidebar(props: Props): React.JSX.Element {
  const recent = [...props.history].sort((a, b) => b.sentAt - a.sentAt).slice(0, HISTORY_SHOWN)
  const saved = [...props.saved].sort((a, b) => a.name.localeCompare(b.name))
  return (
    <div className="flex h-full w-56 shrink-0 flex-col overflow-y-auto border-r border-border px-1.5 pb-2 scrollbar-sleek">
      <SectionLabel>
        {translate('auto.components.requests.RequestSidebar.saved', 'Saved')}
      </SectionLabel>
      {saved.length === 0 ? (
        <p className="px-2 text-xs text-muted-foreground">
          {translate(
            'auto.components.requests.RequestSidebar.noSaved',
            'Saved requests show up here.'
          )}
        </p>
      ) : (
        saved.map((request) => (
          <SavedRow
            key={request.id}
            request={request}
            current={request.id === props.currentRequestId}
            onOpen={() => props.onOpenSaved(request)}
            onRename={(name) => props.onRename(request, name)}
            onDelete={() => props.onDelete(request)}
          />
        ))
      )}
      <SectionLabel>
        {translate('auto.components.requests.RequestSidebar.recent', 'Recent')}
      </SectionLabel>
      {recent.length === 0 ? (
        <p className="px-2 text-xs text-muted-foreground">
          {translate('auto.components.requests.RequestSidebar.noRecent', 'Nothing sent yet.')}
        </p>
      ) : (
        recent.map((entry) => (
          <button
            key={entry.id}
            type="button"
            className={ROW}
            onClick={() => props.onOpenHistory(entry)}
          >
            <MethodTag method={entry.method} />
            <span className="min-w-0 flex-1 truncate font-mono text-[11px]">
              {historyLabel(entry.url)}
            </span>
            <span
              className={cn(
                'shrink-0 text-2xs tabular-nums',
                entry.status === null ? TONE_TEXT.danger : TONE_TEXT[statusTone(entry.status)]
              )}
            >
              {entry.status ?? '—'}
            </span>
          </button>
        ))
      )}
    </div>
  )
}
