// One layout for toasts that ask for an action: icon, three lines of text, actions centred beside them.

import type React from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export type ActionToastTone = 'attention' | 'success' | 'danger'

const TONE_CLASS: Record<ActionToastTone, string> = {
  attention: 'bg-status-attention-background text-status-attention',
  success: 'bg-status-success-background text-status-success',
  danger: 'bg-status-danger-background text-status-danger'
}

export function ActionToast({
  toastId,
  icon,
  tone = 'attention',
  eyebrow,
  title,
  meta,
  primaryLabel,
  onPrimary,
  secondaryLabel
}: {
  toastId: string | number
  icon: React.ReactNode
  tone?: ActionToastTone
  eyebrow: string
  title: string
  meta?: string
  /** Omit for a plain confirmation that only needs to be read. */
  primaryLabel?: string
  onPrimary?: () => void
  /** Dismisses the toast; the item stays waiting wherever it lives. */
  secondaryLabel?: string
}): React.JSX.Element {
  return (
    <div className="flex w-[var(--width)] items-center gap-3 rounded-lg border border-border bg-popover p-3 text-popover-foreground shadow-lg">
      <span
        className={cn(
          'flex size-8 shrink-0 items-center justify-center rounded-full',
          TONE_CLASS[tone]
        )}
      >
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs text-muted-foreground">{eyebrow}</p>
        <p className="truncate text-sm font-medium">{title}</p>
        {meta ? <p className="truncate text-xs text-muted-foreground">{meta}</p> : null}
      </div>
      {secondaryLabel || (primaryLabel && onPrimary) ? (
        <div className="flex shrink-0 items-center gap-1">
          {secondaryLabel ? (
            <Button variant="ghost" size="sm" onClick={() => toast.dismiss(toastId)}>
              {secondaryLabel}
            </Button>
          ) : null}
          {primaryLabel && onPrimary ? (
            <Button
              size="sm"
              onClick={() => {
                toast.dismiss(toastId)
                onPrimary()
              }}
            >
              {primaryLabel}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
