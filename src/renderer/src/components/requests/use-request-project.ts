// The project a Requests tab stores into, and live lists of its records.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAppStore } from '@/store'
import { projectToolDataProjectId } from '../../../../shared/project-tool-data-project-id'
import type {
  ProjectToolDataCollection,
  ProjectToolDataRecordMap
} from '../../../../shared/project-tool-data-types'

export function useRequestsProjectId(worktreeId: string): string | null {
  const repos = useAppStore((s) => s.repos)
  const folderWorkspaces = useAppStore((s) => s.folderWorkspaces)
  return useMemo(
    () =>
      projectToolDataProjectId(
        worktreeId,
        repos.map((repo) => repo.id),
        folderWorkspaces
      ),
    [worktreeId, repos, folderWorkspaces]
  )
}

export type ProjectToolRecords<C extends ProjectToolDataCollection> = {
  records: ProjectToolDataRecordMap[C][]
  loaded: boolean
  error: string | null
}

/** Re-reads the collection whenever anything (this tab, another window, an agent) changes it. */
export function useProjectToolRecords<C extends ProjectToolDataCollection>(
  projectId: string | null,
  collection: C
): ProjectToolRecords<C> {
  const [state, setState] = useState<ProjectToolRecords<C>>({
    records: [],
    loaded: false,
    error: null
  })
  const load = useCallback(async () => {
    if (!projectId) {
      setState({ records: [], loaded: true, error: null })
      return
    }
    const result = await window.api.projectToolData.list(projectId, collection)
    setState(
      result.ok
        ? { records: result.value, loaded: true, error: null }
        : { records: [], loaded: true, error: result.message }
    )
  }, [projectId, collection])

  useEffect(() => {
    let live = true
    const reload = (): void => {
      void load().catch((error: unknown) => {
        if (live) {
          setState({ records: [], loaded: true, error: String(error) })
        }
      })
    }
    reload()
    const stop = window.api.projectToolData.onChanged((change) => {
      if (live && change.projectId === projectId && change.collection === collection) {
        reload()
      }
    })
    return () => {
      live = false
      stop()
    }
  }, [load, projectId, collection])

  return state
}
