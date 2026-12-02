// Live Lighthouse runs, notes, summary and overview for a tab, refreshed on agent and main-process writes.
import { useCallback, useEffect, useState } from 'react'
import type { LighthouseOverview } from '../../../../shared/lighthouse-overview-types'
import type { LighthouseProgressEvent } from '../../../../shared/lighthouse-api-types'
import type {
  LighthouseNote,
  LighthouseRunRecord,
  LighthouseSummary
} from '../../../../shared/lighthouse-types'
import type { ProjectToolDataCollection } from '../../../../shared/project-tool-data-types'

function useProjectToolDataReload(
  projectId: string | null,
  collections: readonly ProjectToolDataCollection[],
  reload: () => void
): void {
  const key = collections.join('|')
  useEffect(() => {
    if (!projectId) {
      return
    }
    reload()
    const wanted = new Set(key.split('|'))
    return window.api.projectToolData.onChanged((change) => {
      if (change.projectId === projectId && wanted.has(change.collection)) {
        reload()
      }
    })
  }, [projectId, key, reload])
}

export type LighthouseRunsState = {
  runs: LighthouseRunRecord[]
  loaded: boolean
  error: string | null
}

export function useLighthouseRuns(projectId: string | null): LighthouseRunsState {
  const [state, setState] = useState<LighthouseRunsState>({ runs: [], loaded: false, error: null })
  const reload = useCallback(() => {
    if (!projectId) {
      return
    }
    void window.api.projectToolData.list(projectId, 'lighthouse-runs').then((result) => {
      setState(
        result.ok
          ? { runs: result.value, loaded: true, error: null }
          : { runs: [], loaded: true, error: result.message }
      )
    })
  }, [projectId])
  useProjectToolDataReload(projectId, ['lighthouse-runs'], reload)
  return state
}

export type LighthouseRunNotes = { notes: LighthouseNote[]; summary: LighthouseSummary | null }

export function useLighthouseRunNotes(projectId: string | null, runId: string): LighthouseRunNotes {
  const [state, setState] = useState<LighthouseRunNotes>({ notes: [], summary: null })
  const reload = useCallback(() => {
    if (!projectId) {
      return
    }
    void Promise.all([
      window.api.projectToolData.list(projectId, 'lighthouse-notes'),
      window.api.projectToolData.get(projectId, 'lighthouse-summaries', runId)
    ]).then(([notes, summary]) => {
      setState({
        notes: notes.ok ? notes.value.filter((note) => note.runId === runId) : [],
        summary: summary.ok ? summary.value : null
      })
    })
  }, [projectId, runId])
  useProjectToolDataReload(projectId, ['lighthouse-notes', 'lighthouse-summaries'], reload)
  return state
}

export type LighthouseOverviewState =
  | { status: 'loading' }
  | { status: 'ready'; overview: LighthouseOverview }
  | { status: 'error'; message: string }

/** Loads once the run is done; refetches if the stored run changes (e.g. a re-saved report). */
export function useLighthouseOverview(
  projectId: string | null,
  run: LighthouseRunRecord | null
): LighthouseOverviewState {
  const [state, setState] = useState<LighthouseOverviewState>({ status: 'loading' })
  const runId = run?.status === 'done' ? run.id : null
  const finishedAt = run?.finishedAt
  useEffect(() => {
    if (!projectId || !runId) {
      return
    }
    let cancelled = false
    setState({ status: 'loading' })
    void window.api.lighthouse.overview(projectId, runId).then((result) => {
      if (!cancelled) {
        setState(
          result.ok
            ? { status: 'ready', overview: result.value }
            : { status: 'error', message: result.message }
        )
      }
    })
    return () => {
      cancelled = true
    }
  }, [projectId, runId, finishedAt])
  return state
}

export function useLighthouseProgress(runId: string | undefined): LighthouseProgressEvent | null {
  const [event, setEvent] = useState<LighthouseProgressEvent | null>(null)
  useEffect(() => {
    setEvent(null)
    if (!runId) {
      return
    }
    return window.api.lighthouse.onProgress((next) => {
      if (next.runId === runId) {
        setEvent(next)
      }
    })
  }, [runId])
  return event
}
