// Waiting task drafts from main, refreshed whenever the store or the release queue changes.
import { useMemo, useSyncExternalStore } from 'react'
import type { TaskDraft } from '../../../../shared/task-draft-types'
import type { DraftsBrowserFeed } from '../comment-drafts/DraftsBrowser'
import { taskDraftFailureMessage } from './task-draft-failure'

type State = { drafts: TaskDraft[]; error: string | null; loaded: boolean }

const EMPTY: State = { drafts: [], error: null, loaded: false }
let state = EMPTY
let stopListening: (() => void) | null = null
let requestSeq = 0
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) {
    listener()
  }
}

export async function refreshTaskDrafts(): Promise<void> {
  const mine = ++requestSeq
  // The web client has no task drafts API.
  if (!window.api.taskDrafts) {
    state = { ...EMPTY, loaded: true }
    emit()
    return
  }
  const result = await window.api.taskDrafts.list('waiting')
  // A slower, older read must not overwrite a newer one.
  if (mine !== requestSeq) {
    return
  }
  state = result.ok
    ? { drafts: result.value, error: null, loaded: true }
    : { ...state, error: taskDraftFailureMessage(result), loaded: true }
  emit()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  if (!stopListening) {
    stopListening = window.api.taskDrafts?.onChanged(() => void refreshTaskDrafts()) ?? (() => {})
    void refreshTaskDrafts()
  }
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0 && stopListening) {
      stopListening()
      stopListening = null
    }
  }
}

const read = (): State => state

export function currentTaskDrafts(): TaskDraft[] {
  return state.drafts
}

/** With a project, `scoped` holds that project's drafts; without one every draft is in scope. */
export function useTaskDrafts(projectId: number | null): DraftsBrowserFeed<TaskDraft> {
  const current = useSyncExternalStore(subscribe, read, read)
  return useMemo(
    () => ({
      drafts: current.drafts,
      scoped:
        projectId === null
          ? current.drafts
          : current.drafts.filter((draft) => draft.projectId === projectId),
      hasScope: projectId !== null,
      error: current.error,
      loaded: current.loaded
    }),
    [current, projectId]
  )
}

export function resetTaskDraftsForTests(): void {
  state = EMPTY
  requestSeq = 0
  stopListening?.()
  stopListening = null
  listeners.clear()
}
