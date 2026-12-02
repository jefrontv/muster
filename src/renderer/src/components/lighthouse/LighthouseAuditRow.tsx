// One audit: a dense row that expands to its description, flagged items and notes.
import type React from 'react'
import { useEffect, useState } from 'react'
import { ChevronRight, LoaderCircle } from 'lucide-react'
import CommentMarkdown from '@/components/sidebar/CommentMarkdown'
import { cn } from '@/lib/utils'
import type {
  LighthouseAuditDetail,
  LighthouseAuditSummary
} from '../../../../shared/lighthouse-overview-types'
import { lighthouseAuditGroupId } from './lighthouse-audit-groups'
import { useLighthouseRun } from './lighthouse-run-context'
import { LighthouseAuditDetailTable } from './LighthouseAuditDetailTable'
import { LighthouseNoteCount, LighthouseNotes } from './LighthouseNotes'

const STATUS_DOT = {
  failed: 'bg-status-danger',
  warnings: 'bg-status-attention',
  passed: 'bg-status-success',
  other: 'bg-muted-foreground'
} as const

type DetailState =
  | { status: 'idle' | 'loading' }
  | { status: 'ready'; detail: LighthouseAuditDetail }
  | { status: 'error'; message: string }

function AuditBody({ audit }: { audit: LighthouseAuditSummary }): React.JSX.Element {
  const run = useLighthouseRun()
  const [state, setState] = useState<DetailState>({ status: 'idle' })
  useEffect(() => {
    if (!run) {
      return
    }
    let cancelled = false
    setState({ status: 'loading' })
    void run.loadAudit(audit.id).then((result) => {
      if (!cancelled) {
        setState(
          result.ok
            ? { status: 'ready', detail: result.value }
            : { status: 'error', message: result.message }
        )
      }
    })
    return () => {
      cancelled = true
    }
  }, [run, audit.id])
  const detail = state.status === 'ready' ? state.detail : null
  return (
    <div className="space-y-3 pb-3 pl-9 pr-2">
      <CommentMarkdown content={audit.description} className="text-xs text-muted-foreground" />
      {state.status === 'loading' ? (
        <LoaderCircle className="size-4 animate-spin text-muted-foreground" />
      ) : null}
      {state.status === 'error' ? (
        <p className="text-xs text-status-danger">{state.message}</p>
      ) : null}
      {detail?.errorMessage ? (
        <p className="text-xs text-status-danger">{detail.errorMessage}</p>
      ) : null}
      {detail?.warnings?.map((warning) => (
        <p key={warning} className="text-xs text-status-attention">
          {warning}
        </p>
      ))}
      {detail ? <LighthouseAuditDetailTable detail={detail} /> : null}
      <LighthouseNotes target={{ kind: 'audit', auditId: audit.id }} />
    </div>
  )
}

export function LighthouseAuditRow({
  audit,
  defaultOpen = false
}: {
  audit: LighthouseAuditSummary
  defaultOpen?: boolean
}): React.JSX.Element {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <li
      className="border-b border-border last:border-b-0"
      data-testid="lighthouse-audit"
      data-audit-id={audit.id}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-accent"
      >
        <ChevronRight
          className={cn(
            'size-3.5 shrink-0 text-muted-foreground transition-transform',
            open && 'rotate-90'
          )}
        />
        <span
          className={cn('size-2 shrink-0 rounded-full', STATUS_DOT[lighthouseAuditGroupId(audit)])}
        />
        <span className="min-w-0 flex-1 truncate text-[13px]">{audit.title}</span>
        <LighthouseNoteCount target={{ kind: 'audit', auditId: audit.id }} />
        {audit.displayValue ? (
          <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
            {audit.displayValue}
          </span>
        ) : null}
      </button>
      {open ? <AuditBody audit={audit} /> : null}
    </li>
  )
}
