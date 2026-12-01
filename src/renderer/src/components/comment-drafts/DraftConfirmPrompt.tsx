// The tick/cross second click behind Post or Create, and the "sends in about N min" hint for timed release.
import { Check, X } from 'lucide-react'
import type React from 'react'
import { useEffect, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { translate } from '@/i18n/i18n'
import {
  lastReleasedOf,
  previewCommentDraftRelease,
  type CommentDraftReleaseSettings,
  type DraftKind
} from '../../../../shared/comment-draft-release'
import { currentCommentDraftQueue } from './comment-draft-queue-feed'

// How long the prompt waits for an answer before it backs out.
export const CONFIRM_MS = 5_000

export function releaseHint(
  prefs: CommentDraftReleaseSettings,
  kind: DraftKind = 'comment'
): string | undefined {
  const queue = currentCommentDraftQueue()
  const preview = previewCommentDraftRelease(
    prefs,
    queue.entries,
    lastReleasedOf(queue)[kind],
    Date.now(),
    kind
  )
  if (!preview) {
    return undefined
  }
  const minutes = Math.max(1, Math.round(preview.inMs / 60_000))
  return preview.position > 1
    ? translate(
        'auto.components.commentDrafts.release.hintQueued',
        'Sends #{{value0}} in line, in about {{value1}} min',
        { value0: preview.position, value1: minutes }
      )
    : translate('auto.components.commentDrafts.release.hint', 'Sends in about {{value0}} min', {
        value0: minutes
      })
}

export function DraftConfirmPrompt({
  question,
  confirmLabel,
  size,
  onConfirm,
  onCancel
}: {
  question: string
  confirmLabel: string
  size: 'xs' | 'sm'
  onConfirm: () => void
  onCancel: () => void
}): React.JSX.Element {
  const confirmRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    confirmRef.current?.focus()
  }, [])
  const icon = size === 'xs' ? 'icon-xs' : 'icon-sm'
  return (
    <div
      role="group"
      aria-label={question}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          onCancel()
        }
      }}
      className="flex min-w-0 items-center gap-1 duration-150 animate-in fade-in-0 slide-in-from-left-1 motion-reduce:animate-none"
    >
      <span className="max-w-[11rem] truncate pr-0.5 text-xs font-medium text-foreground">
        {question}
      </span>
      <Button
        ref={confirmRef}
        type="button"
        size={icon}
        aria-label={confirmLabel}
        title={confirmLabel}
        onClick={onConfirm}
        className="rounded-full"
      >
        <Check />
      </Button>
      <Button
        type="button"
        size={icon}
        variant="ghost"
        aria-label={translate('auto.components.commentDrafts.confirmCancel', 'Cancel')}
        title={translate('auto.components.commentDrafts.confirmCancel', 'Cancel')}
        onClick={onCancel}
        className="rounded-full text-chat-ink-tertiary hover:text-foreground"
      >
        <X />
      </Button>
    </div>
  )
}
