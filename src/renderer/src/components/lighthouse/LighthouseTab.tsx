// Lighthouse tab: start a test, follow its progress, and read the overview with notes.
import type React from 'react'
import { useCallback, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { useAppStore } from '@/store'
import type { LighthouseRunOptions, LighthouseRunRecord } from '../../../../shared/lighthouse-types'
import { DotEmptyMark } from '../brand/dot-empty-mark'
import { LighthouseNotesContext, useLighthouseNotesApi } from './lighthouse-notes-context'
import { LighthouseRunContext, useLighthouseRunContextValue } from './lighthouse-run-context'
import { lighthouseRunHost, runsForUrl, sortRunsNewestFirst } from './lighthouse-runs'
import { LighthouseOverview } from './LighthouseOverview'
import { LighthouseRunStatus } from './LighthouseRunStatus'
import { LighthouseStartForm } from './LighthouseStartForm'
import { LighthouseToolbar } from './LighthouseToolbar'
import {
  useLighthouseOverview,
  useLighthouseProgress,
  useLighthouseRunNotes,
  useLighthouseRuns
} from './use-lighthouse-data'
import { useLighthouseWorkspace } from './use-lighthouse-workspace'

export type LighthouseTabProps = {
  fileId: string
  worktreeId: string
  runId?: string
  url?: string
}

function Message({ title, body }: { title: string; body?: string }): React.JSX.Element {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-1 p-6 text-center">
      <DotEmptyMark className="mb-3" />
      <h2 className="text-sm font-medium text-foreground">{title}</h2>
      {body ? <p className="text-xs text-muted-foreground">{body}</p> : null}
    </div>
  )
}

function RunView({
  projectId,
  worktreeId,
  workspacePath,
  run,
  runs,
  onOpenRun,
  onNewTest,
  onStart
}: {
  projectId: string
  worktreeId: string
  workspacePath: string | null
  run: LighthouseRunRecord
  runs: LighthouseRunRecord[]
  onOpenRun: (run: LighthouseRunRecord) => void
  onNewTest: () => void
  onStart: (options: LighthouseRunOptions) => Promise<boolean>
}): React.JSX.Element {
  const { notes, summary } = useLighthouseRunNotes(projectId, run.id)
  const notesApi = useLighthouseNotesApi(projectId, run.id, notes)
  const runContext = useLighthouseRunContextValue(projectId, run.id)
  const overview = useLighthouseOverview(projectId, run)
  const progress = useLighthouseProgress(run.status === 'running' ? run.id : undefined)
  const ready = overview.status === 'ready' && run.status === 'done' ? overview.overview : null
  const exportTarget = useMemo(
    () =>
      ready ? { projectId, worktreeId, workspacePath, overview: ready, summary, notes } : null,
    [ready, projectId, worktreeId, workspacePath, summary, notes]
  )
  const openRunById = (id: string): void => {
    const target = runs.find((candidate) => candidate.id === id)
    if (target) {
      onOpenRun(target)
    }
  }

  let body: React.JSX.Element
  if (run.status !== 'done') {
    body = (
      <LighthouseRunStatus
        run={run}
        progress={progress}
        onCancel={() => void window.api.lighthouse.cancel(projectId, run.id)}
        onRetry={() =>
          void onStart({ url: run.url, device: run.device, categories: run.categories })
        }
        onNewTest={onNewTest}
      />
    )
  } else if (overview.status === 'error') {
    body = (
      <Message
        title={translate(
          'auto.components.lighthouse.LighthouseTab.overviewFailed',
          'The report could not be read'
        )}
        body={overview.message}
      />
    )
  } else if (!ready) {
    body = <div className="h-full" />
  } else {
    body = (
      <LighthouseOverview
        projectId={projectId}
        overview={ready}
        summary={summary}
        onOpenRun={openRunById}
      />
    )
  }

  return (
    <LighthouseRunContext.Provider value={runContext}>
      <LighthouseNotesContext.Provider value={notesApi}>
        <div className="flex h-full min-h-0 flex-col">
          <LighthouseToolbar
            runs={runsForUrl(runs, run.url)}
            currentRunId={run.id}
            exportTarget={exportTarget}
            onOpenRun={onOpenRun}
            onNewTest={onNewTest}
          />
          <div className="min-h-0 flex-1 overflow-y-auto">{body}</div>
        </div>
      </LighthouseNotesContext.Provider>
    </LighthouseRunContext.Provider>
  )
}

export default function LighthouseTab({
  fileId,
  worktreeId,
  runId,
  url
}: LighthouseTabProps): React.JSX.Element {
  const updateProjectToolTab = useAppStore((s) => s.updateProjectToolTab)
  const workspace = useLighthouseWorkspace(worktreeId)
  const { projectId } = workspace
  const { runs, loaded, error } = useLighthouseRuns(projectId)
  const [formDefaults, setFormDefaults] =
    useState<Pick<LighthouseRunOptions, 'device' | 'categories'>>()

  const onStart = useCallback(
    async (options: LighthouseRunOptions): Promise<boolean> => {
      if (!projectId) {
        return false
      }
      const result = await window.api.lighthouse.start({ ...options, projectId })
      if (!result.ok) {
        toast.error(result.message)
        return false
      }
      updateProjectToolTab(fileId, {
        runId: result.value.id,
        url: options.url,
        label: translate(
          'auto.components.lighthouse.LighthouseTab.tabLabel',
          'Lighthouse: {{host}}',
          {
            host: lighthouseRunHost(options.url)
          }
        )
      })
      return true
    },
    [projectId, fileId, updateProjectToolTab]
  )
  const onOpenRun = useCallback(
    (run: LighthouseRunRecord) => updateProjectToolTab(fileId, { runId: run.id, url: run.url }),
    [fileId, updateProjectToolTab]
  )

  if (!projectId) {
    return (
      <Message
        title={translate(
          'auto.components.lighthouse.LighthouseTab.noProject',
          'This workspace is still loading'
        )}
        body={translate(
          'auto.components.lighthouse.LighthouseTab.noProjectBody',
          'Lighthouse tests are saved per project, so the tab waits for the project to load.'
        )}
      />
    )
  }

  const run = runId ? runs.find((candidate) => candidate.id === runId) : undefined
  if (!runId) {
    return (
      <div
        className="h-full overflow-y-auto bg-editor-surface"
        data-testid="lighthouse-tab"
        data-file-id={fileId}
      >
        <LighthouseStartForm
          key={url ?? ''}
          initialUrl={url ?? workspace.siteUrl ?? ''}
          initialOptions={formDefaults}
          recentRuns={sortRunsNewestFirst(runs)}
          onStart={onStart}
          onOpenRun={onOpenRun}
        />
      </div>
    )
  }
  if (!run) {
    return loaded ? (
      <Message
        title={translate(
          'auto.components.lighthouse.LighthouseTab.missing',
          'This test is no longer saved'
        )}
        body={error ?? undefined}
      />
    ) : (
      <div className="h-full bg-editor-surface" />
    )
  }
  return (
    <div
      className="h-full bg-editor-surface"
      data-testid="lighthouse-tab"
      data-file-id={fileId}
      data-run-id={runId}
    >
      <RunView
        projectId={projectId}
        worktreeId={worktreeId}
        workspacePath={workspace.path}
        run={run}
        runs={runs}
        onOpenRun={onOpenRun}
        onStart={onStart}
        onNewTest={() => {
          setFormDefaults({ device: run.device, categories: run.categories })
          updateProjectToolTab(fileId, { runId: '', url: run.url })
        }}
      />
    </div>
  )
}
