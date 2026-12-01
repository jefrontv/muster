// The timed release queue as a shared external store, plus task names for its rows.
import { useSyncExternalStore } from 'react'
import type { BotsCommentDraftTask } from '../../../../shared/bots-comment-draft-types'
import type { CommentDraftQueueState } from '../../../../shared/comment-draft-release'

export type CommentDraftQueueFeed = CommentDraftQueueState & {
  tasks: Record<number, BotsCommentDraftTask>
}

const EMPTY: CommentDraftQueueFeed = { entries: [], paused: null, lastReleasedAt: null, tasks: {} }

type Listener = () => void

let state: CommentDraftQueueFeed = EMPTY
const listeners = new Set<Listener>()
let stop: (() => void) | null = null
const asked = new Set<number>()

function set(next: Partial<CommentDraftQueueFeed>): void {
  state = { ...state, ...next }
  for (const listener of listeners) {
    listener()
  }
}

function lookUpTasks(next: CommentDraftQueueState): void {
  for (const entry of next.entries) {
    if (asked.has(entry.taskId)) {
      continue
    }
    asked.add(entry.taskId)
    void window.api.bots
      .commentDraftTask({ projectId: entry.projectId, taskId: entry.taskId })
      .then((result) => {
        if (result.ok) {
          set({ tasks: { ...state.tasks, [entry.taskId]: result.value } })
        }
      })
      .catch(() => {})
  }
}

function apply(next: CommentDraftQueueState): void {
  set(next)
  lookUpTasks(next)
}

export function refreshCommentDraftQueue(): void {
  void window.api.bots
    .commentDraftQueueState()
    .then(apply)
    .catch(() => {})
}

function subscribe(listener: Listener): () => void {
  listeners.add(listener)
  if (!stop) {
    stop = window.api.bots.onCommentDraftQueueChanged(apply)
    refreshCommentDraftQueue()
  }
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0 && stop) {
      stop()
      stop = null
    }
  }
}

function getState(): CommentDraftQueueFeed {
  return state
}

export function useCommentDraftQueue(): CommentDraftQueueFeed {
  return useSyncExternalStore(subscribe, getState, getState)
}

/** Latest known queue, for plain functions outside React. */
export function currentCommentDraftQueue(): CommentDraftQueueFeed {
  return state
}

export function resetCommentDraftQueueForTests(): void {
  stop?.()
  stop = null
  listeners.clear()
  asked.clear()
  state = EMPTY
}
