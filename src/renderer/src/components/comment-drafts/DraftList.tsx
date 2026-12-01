// Waiting drafts as an inbox: collapsed rows show a preview and actions; one row opens to show it all.
import type React from 'react'
import { useEffect, useState } from 'react'
import { ROW_HOVER } from '@/components/ui/hover-fill-classes'
import {
  consumeCommentDraftFocus,
  useCommentDraftFocusRequest
} from './comment-draft-focus-request'

export function DraftList<D extends { id: string }>({
  drafts,
  heading,
  body
}: {
  drafts: D[]
  heading: (draft: D) => React.ReactNode
  body: (draft: D, open: boolean, onToggle: () => void) => React.ReactNode
}): React.JSX.Element {
  // Rows start collapsed; their actions show either way.
  const [openId, setOpenId] = useState<string | null>(null)
  const focusRequest = useCommentDraftFocusRequest()
  const wanted = focusRequest && drafts.some((d) => d.id === focusRequest.id) ? focusRequest : null

  useEffect(() => {
    if (!wanted) {
      return
    }
    setOpenId(wanted.id)
    consumeCommentDraftFocus(wanted.id)
    // After the row opens, so it scrolls to its full height.
    const frame = requestAnimationFrame(() => {
      const row = document.querySelector<HTMLElement>(`[data-draft-id="${CSS.escape(wanted.id)}"]`)
      row?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
      row?.querySelector<HTMLButtonElement>('button[aria-expanded]')?.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(frame)
  }, [wanted])

  return (
    <ol className="flex flex-col">
      {drafts.map((draft) => {
        const open = openId === draft.id
        const onToggle = (): void => setOpenId(open ? null : draft.id)
        const bodyId = `draft-${draft.id}`
        return (
          <li
            key={draft.id}
            data-draft-id={draft.id}
            className={`border-b border-border px-3 py-2.5 transition-colors last:border-b-0 ${ROW_HOVER} has-[button:focus-visible]:bg-accent`}
          >
            <button
              type="button"
              aria-expanded={open}
              aria-controls={bodyId}
              onClick={onToggle}
              // Focus tints the whole row (on the li) instead of drawing a rounded ring round the header.
              className="flex w-full min-w-0 flex-col gap-0.5 text-left outline-none"
            >
              {heading(draft)}
            </button>
            <div id={bodyId} className="mt-1.5">
              {body(draft, open, onToggle)}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
