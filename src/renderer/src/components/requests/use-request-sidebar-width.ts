// Drag, double-click and arrow-key resizing for the Requests sidebar; the width is remembered.
import type React from 'react'
import { useCallback, useState } from 'react'
import { useSidebarResize } from '@/hooks/useSidebarResize'
import { translate } from '@/i18n/i18n'

export const REQUEST_SIDEBAR_MIN_WIDTH = 200
export const REQUEST_SIDEBAR_MAX_WIDTH = 480
export const REQUEST_SIDEBAR_DEFAULT_WIDTH = 224
const STORAGE_KEY = 'muster.requests.sidebarWidth'
const KEY_STEP_PX = 16

export function clampRequestSidebarWidth(width: number): number {
  return Math.round(Math.min(REQUEST_SIDEBAR_MAX_WIDTH, Math.max(REQUEST_SIDEBAR_MIN_WIDTH, width)))
}

function readStoredWidth(): number {
  try {
    const stored = Number(window.localStorage.getItem(STORAGE_KEY))
    return stored > 0 ? clampRequestSidebarWidth(stored) : REQUEST_SIDEBAR_DEFAULT_WIDTH
  } catch {
    return REQUEST_SIDEBAR_DEFAULT_WIDTH
  }
}

export function useRequestSidebarWidth(): {
  containerRef: React.RefObject<HTMLDivElement | null>
  width: number
  isResizing: boolean
  separatorProps: React.HTMLAttributes<HTMLDivElement> & { role: 'separator' }
} {
  const [width, setStoredWidth] = useState(readStoredWidth)
  const setWidth = useCallback((next: number) => {
    const clamped = clampRequestSidebarWidth(next)
    setStoredWidth(clamped)
    try {
      window.localStorage.setItem(STORAGE_KEY, String(clamped))
    } catch {
      // Storage can be unavailable; the width then lasts for this session only.
    }
  }, [])
  const { containerRef, onResizeStart, isResizing } = useSidebarResize<HTMLDivElement>({
    isOpen: true,
    width,
    minWidth: REQUEST_SIDEBAR_MIN_WIDTH,
    maxWidth: REQUEST_SIDEBAR_MAX_WIDTH,
    deltaSign: 1,
    setWidth
  })
  const onKeyDown = (event: React.KeyboardEvent): void => {
    const next: Record<string, number> = {
      ArrowLeft: width - KEY_STEP_PX,
      ArrowRight: width + KEY_STEP_PX,
      Home: REQUEST_SIDEBAR_MIN_WIDTH,
      End: REQUEST_SIDEBAR_MAX_WIDTH
    }
    if (event.key in next) {
      event.preventDefault()
      setWidth(next[event.key])
    }
  }
  return {
    containerRef,
    width,
    isResizing,
    separatorProps: {
      role: 'separator',
      tabIndex: 0,
      'aria-orientation': 'vertical',
      'aria-label': translate(
        'auto.components.requests.RequestSidebar.resize',
        'Resize saved requests'
      ),
      'aria-valuenow': width,
      'aria-valuemin': REQUEST_SIDEBAR_MIN_WIDTH,
      'aria-valuemax': REQUEST_SIDEBAR_MAX_WIDTH,
      // The drag overlay takes the mouseup, so no dblclick reaches the handle; count clicks here.
      onMouseDown: (event) =>
        event.detail === 2 ? setWidth(REQUEST_SIDEBAR_DEFAULT_WIDTH) : onResizeStart(event),
      onKeyDown
    }
  }
}
