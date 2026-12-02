// Tab toolbar: run history and New test on the left, report and export actions on the right.
import type React from 'react'
import { useState } from 'react'
import {
  Check,
  ChevronDown,
  ExternalLink,
  FileDown,
  FolderDown,
  History,
  NotebookPen,
  Plus
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { translate } from '@/i18n/i18n'
import { cn } from '@/lib/utils'
import type { LighthouseRunRecord } from '../../../../shared/lighthouse-types'
import {
  lighthouseScoreBand,
  lighthouseScorePercent
} from '../../../../shared/lighthouse-export-ratings'
import { SCORE_BAND_TEXT } from './lighthouse-band-classes'
import {
  exportLighthouseHtml,
  exportLighthousePdf,
  openLighthouseReportInBrowser,
  saveLighthouseReportToProject,
  saveLighthouseToPages,
  type LighthouseExportTarget
} from './lighthouse-export-actions'
import { formatLighthouseNoteTime } from './lighthouse-notes-context'

function runStatusText(run: LighthouseRunRecord): React.ReactNode {
  if (run.status === 'running') {
    return translate('auto.components.lighthouse.LighthouseToolbar.running', 'Running')
  }
  if (run.status === 'failed') {
    return translate('auto.components.lighthouse.LighthouseToolbar.failed', 'Failed')
  }
  const score = run.scores.performance
  return (
    <span className={cn('tabular-nums', SCORE_BAND_TEXT[lighthouseScoreBand(score)])}>
      {lighthouseScorePercent(score) ?? '–'}
    </span>
  )
}

function HistoryMenu({
  runs,
  currentRunId,
  onOpenRun
}: {
  runs: LighthouseRunRecord[]
  currentRunId: string
  onOpenRun: (run: LighthouseRunRecord) => void
}): React.JSX.Element {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="xs" variant="ghost" disabled={runs.length === 0}>
          <History />
          {translate('auto.components.lighthouse.LighthouseToolbar.history', 'History')}
          <span className="text-muted-foreground tabular-nums">{runs.length}</span>
          <ChevronDown />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="scrollbar-sleek max-h-80 w-72 overflow-y-auto">
        {runs.map((run) => (
          <DropdownMenuItem key={run.id} onSelect={() => onOpenRun(run)} className="gap-2 pl-8">
            {run.id === currentRunId ? <Check className="absolute left-2 size-3.5" /> : null}
            <span className="min-w-0 flex-1 truncate">
              {run.name ? `${run.name} · ` : null}
              {formatLighthouseNoteTime(run.startedAt)}
              <span className="text-muted-foreground">
                {' · '}
                {run.device === 'mobile'
                  ? translate('auto.components.lighthouse.labels.mobile', 'Mobile')
                  : translate('auto.components.lighthouse.labels.desktop', 'Desktop')}
              </span>
            </span>
            <span className="text-xs">{runStatusText(run)}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function ExportActions({ target }: { target: LighthouseExportTarget }): React.JSX.Element {
  const [busy, setBusy] = useState(false)
  const run = (action: (t: LighthouseExportTarget) => Promise<unknown>) => () => {
    setBusy(true)
    void action(target).finally(() => setBusy(false))
  }
  return (
    <div className="ml-auto flex items-center gap-1">
      <Button
        size="xs"
        variant="ghost"
        disabled={busy}
        onClick={run(openLighthouseReportInBrowser)}
      >
        <ExternalLink />
        {translate('auto.components.lighthouse.LighthouseToolbar.openReport', 'Open report')}
      </Button>
      <Button
        size="xs"
        variant="ghost"
        disabled={busy}
        onClick={run(saveLighthouseReportToProject)}
      >
        <FolderDown />
        {translate(
          'auto.components.lighthouse.LighthouseToolbar.saveReport',
          'Save report to project'
        )}
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="xs" variant="ghost" disabled={busy}>
            <FileDown />
            {translate('auto.components.lighthouse.LighthouseToolbar.export', 'Export')}
            <ChevronDown />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={run(exportLighthouseHtml)}>
            {translate(
              'auto.components.lighthouse.LighthouseToolbar.exportHtml',
              'HTML into the workspace'
            )}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={run(exportLighthousePdf)}>
            {translate('auto.components.lighthouse.LighthouseToolbar.exportPdf', 'PDF…')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Button size="xs" variant="ghost" disabled={busy} onClick={run(saveLighthouseToPages)}>
        <NotebookPen />
        {translate('auto.components.lighthouse.LighthouseToolbar.savePages', 'Save to Pages')}
      </Button>
    </div>
  )
}

export function LighthouseToolbar({
  runs,
  currentRunId,
  exportTarget,
  onOpenRun,
  onNewTest
}: {
  runs: LighthouseRunRecord[]
  currentRunId: string
  /** Set once the overview has loaded. */
  exportTarget: LighthouseExportTarget | null
  onOpenRun: (run: LighthouseRunRecord) => void
  onNewTest: () => void
}): React.JSX.Element {
  return (
    <div className="flex shrink-0 items-center gap-1 border-b border-border px-3 py-1.5">
      <HistoryMenu runs={runs} currentRunId={currentRunId} onOpenRun={onOpenRun} />
      <Button size="xs" variant="ghost" onClick={onNewTest}>
        <Plus />
        {translate('auto.components.lighthouse.LighthouseToolbar.newTest', 'New test')}
      </Button>
      {exportTarget ? <ExportActions target={exportTarget} /> : null}
    </div>
  )
}
