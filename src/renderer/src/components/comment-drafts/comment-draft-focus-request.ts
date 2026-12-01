// "Review" on a toast asks the drafts panel to bring one draft forward; it waits until a view shows it.
import { useSyncExternalStore } from 'react'

export type CommentDraftFocusRequest = { id: string; seq: number } | null

let request: CommentDraftFocusRequest = null
let seq = 0
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) {
    listener()
  }
}

export function requestCommentDraftFocus(id: string): void {
  request = { id, seq: ++seq }
  emit()
}

/** Called by the view that showed the draft, so a later remount does not jump again. */
export function consumeCommentDraftFocus(id: string): void {
  if (request?.id === id) {
    request = null
    emit()
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

const read = (): CommentDraftFocusRequest => request

export function useCommentDraftFocusRequest(): CommentDraftFocusRequest {
  return useSyncExternalStore(subscribe, read, read)
}
