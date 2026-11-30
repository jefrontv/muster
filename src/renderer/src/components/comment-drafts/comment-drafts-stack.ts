// Which draft the stack shows, kept by id so posting the top card lands on the one that slid up.
export function resolveStackIndex(
  ids: readonly string[],
  currentId: string | null,
  lastIndex: number
): number {
  if (ids.length === 0) {
    return 0
  }
  const found = currentId === null ? -1 : ids.indexOf(currentId)
  if (found >= 0) {
    return found
  }
  return Math.min(Math.max(lastIndex, 0), ids.length - 1)
}

export function stepStackIndex(index: number, step: 1 | -1, total: number): number {
  return total === 0 ? 0 : (index + step + total) % total
}

/** Arrow keys and J/K page the stack, except while the user is typing in it. */
export function stackKeyStep(event: {
  key: string
  metaKey: boolean
  ctrlKey: boolean
  altKey: boolean
  target: EventTarget | null
}): 1 | -1 | 0 {
  if (event.metaKey || event.ctrlKey || event.altKey) {
    return 0
  }
  const target = event.target as HTMLElement | null
  if (
    target?.closest?.('input, textarea, [contenteditable="true"], [role="menu"], [role="dialog"]')
  ) {
    return 0
  }
  if (event.key === 'ArrowRight' || event.key === 'j' || event.key === 'J') {
    return 1
  }
  if (event.key === 'ArrowLeft' || event.key === 'k' || event.key === 'K') {
    return -1
  }
  return 0
}

const VIEW_KEY = 'muster.commentDrafts.view'
export type CommentDraftsView = 'list' | 'stack'

export function readCommentDraftsView(): CommentDraftsView {
  try {
    return localStorage.getItem(VIEW_KEY) === 'stack' ? 'stack' : 'list'
  } catch {
    return 'list'
  }
}

export function writeCommentDraftsView(view: CommentDraftsView): void {
  try {
    localStorage.setItem(VIEW_KEY, view)
  } catch {
    // A view preference is a convenience; the panel still works without it.
  }
}
