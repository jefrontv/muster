import type React from 'react'
import { cn } from '@/lib/utils'

export type ToastStatusTone = 'success' | 'danger' | 'attention' | 'info' | 'muted'

const TONE_CLASS: Record<ToastStatusTone, string> = {
  success: 'bg-status-success-background text-status-success',
  danger: 'bg-status-danger-background text-status-danger',
  attention: 'bg-status-attention-background text-status-attention',
  info: 'bg-status-info-background text-status-info',
  muted: 'bg-muted text-muted-foreground'
}

/** The tinted circle ActionToast puts behind its icon, shared with plain Sonner toasts. */
export function ToastStatusIcon({
  tone,
  children
}: {
  tone: ToastStatusTone
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <span
      data-toast-tone={tone}
      className={cn(
        'flex size-8 shrink-0 items-center justify-center rounded-full',
        TONE_CLASS[tone]
      )}
    >
      {children}
    </span>
  )
}
