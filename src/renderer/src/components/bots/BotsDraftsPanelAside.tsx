// The open drafts panel's frame, with a drag handle on its left edge.
import type React from 'react'
import {
  LEFT_EDGE_RESIZE_HANDLE_CLASS_NAME,
  WORKTREE_SIDEBAR_RESIZE_HANDLE_LINE_CLASS_NAME
} from '@/components/sidebar/sidebar-resize-handle-style'
import { cn } from '@/lib/utils'
import { useBotsDraftsPanelWidth } from './use-bots-drafts-panel-width'

export function BotsDraftsPanelAside({
  label,
  overlay,
  onEscape,
  children
}: {
  label: string
  overlay: boolean
  onEscape: () => void
  children: React.ReactNode
}): React.JSX.Element {
  const { containerRef, isResizing, separatorProps } = useBotsDraftsPanelWidth()
  return (
    <aside
      ref={containerRef}
      aria-label={label}
      onKeyDown={(event) => {
        if (overlay && event.key === 'Escape' && !event.defaultPrevented) {
          onEscape()
        }
      }}
      className={cn(
        'flex min-h-0 shrink-0 flex-col border-l border-chat-line-2 bg-background',
        overlay
          ? 'absolute inset-y-0 right-11 z-20 max-w-[calc(100%-2.75rem)] shadow-chat-panel'
          : 'relative'
      )}
    >
      <div {...separatorProps} className={LEFT_EDGE_RESIZE_HANDLE_CLASS_NAME}>
        <div
          className={cn(
            WORKTREE_SIDEBAR_RESIZE_HANDLE_LINE_CLASS_NAME,
            'group-focus-visible:bg-ring',
            isResizing && 'bg-ring'
          )}
        />
      </div>
      {children}
    </aside>
  )
}
