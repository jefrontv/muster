// Drag, double-click and arrow-key resizing for the Bots drafts panel, on the app's sidebar resize hook.
import type React from 'react'
import { useEffect, useState } from 'react'
import { useSidebarResize } from '@/hooks/useSidebarResize'
import { translate } from '@/i18n/i18n'

export const BOTS_DRAFTS_PANEL_DEFAULT_WIDTH = 340
const MIN_WIDTH = 300
const MAX_WIDTH = 720
// The bot conversation beside the panel keeps at least this much room.
const CONVERSATION_MIN_WIDTH = 400
const KEY_STEP_PX = 16
const WIDTH_KEY = 'muster.botsDraftsPanel.width'

function readWidth(): number {
  try {
    const stored = Number(localStorage.getItem(WIDTH_KEY))
    return Number.isFinite(stored) && stored > 0 ? stored : BOTS_DRAFTS_PANEL_DEFAULT_WIDTH
  } catch {
    return BOTS_DRAFTS_PANEL_DEFAULT_WIDTH
  }
}

export function botsDraftsPanelMaxWidth(paneWidth: number | undefined): number {
  return paneWidth
    ? Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, paneWidth - CONVERSATION_MIN_WIDTH))
    : MAX_WIDTH
}

export function useBotsDraftsPanelWidth(): {
  containerRef: React.RefObject<HTMLElement | null>
  isResizing: boolean
  separatorProps: React.HTMLAttributes<HTMLDivElement> & { role: 'separator' }
} {
  const [stored, setStored] = useState(readWidth)
  const [paneWidth, setPaneWidth] = useState<number | undefined>(undefined)
  const maxWidth = botsDraftsPanelMaxWidth(paneWidth)
  const width = Math.min(maxWidth, Math.max(MIN_WIDTH, stored))
  const setWidth = (next: number): void => {
    setStored(next)
    try {
      localStorage.setItem(WIDTH_KEY, String(Math.round(next)))
    } catch {
      // Storage full or blocked: the width still applies until reload.
    }
  }
  // deltaSign -1: the panel is on the right, so dragging its handle left widens it.
  const { containerRef, onResizeStart, isResizing } = useSidebarResize<HTMLElement>({
    isOpen: true,
    width,
    minWidth: MIN_WIDTH,
    maxWidth,
    deltaSign: -1,
    setWidth
  })

  useEffect(() => {
    const pane = containerRef.current?.parentElement
    if (!pane) {
      return undefined
    }
    const observer = new ResizeObserver(() => setPaneWidth(pane.clientWidth))
    observer.observe(pane)
    setPaneWidth(pane.clientWidth)
    return () => observer.disconnect()
  }, [containerRef])

  const onKeyDown = (event: React.KeyboardEvent): void => {
    const next: Record<string, number> = {
      ArrowLeft: width + KEY_STEP_PX,
      ArrowRight: width - KEY_STEP_PX,
      Home: MIN_WIDTH,
      End: maxWidth
    }
    if (event.key in next) {
      event.preventDefault()
      setWidth(Math.min(maxWidth, Math.max(MIN_WIDTH, next[event.key])))
    }
  }

  return {
    containerRef,
    isResizing,
    separatorProps: {
      role: 'separator',
      tabIndex: 0,
      'aria-orientation': 'vertical',
      'aria-label': translate('auto.components.bots.drafts.resize', 'Resize drafts panel'),
      'aria-valuenow': width,
      'aria-valuemin': MIN_WIDTH,
      'aria-valuemax': maxWidth,
      // The drag overlay takes the mouseup, so no dblclick reaches the handle; count clicks here.
      onMouseDown: (event) =>
        event.detail === 2 ? setWidth(BOTS_DRAFTS_PANEL_DEFAULT_WIDTH) : onResizeStart(event),
      onKeyDown
    }
  }
}
