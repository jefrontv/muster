// Wheel and trackpad gestures flip the draft deck; one gesture, momentum included, moves one card.
import type React from 'react'
import { useEffect, useRef } from 'react'

const STEP_DISTANCE = 40
const MIN_LOCK_MS = 320
// Momentum events keep arriving after a swipe; wait for this much quiet before the next flip.
const QUIET_MS = 160

export type WheelStepper = (delta: number, now: number) => 1 | -1 | 0

export function createWheelStepper(): WheelStepper {
  let travelled = 0
  let lockedUntil = 0
  return (delta, now) => {
    if (now < lockedUntil) {
      lockedUntil = Math.max(lockedUntil, now + QUIET_MS)
      travelled = 0
      return 0
    }
    // A reversal starts a fresh gesture rather than cancelling distance already travelled.
    if (Math.sign(delta) !== Math.sign(travelled)) {
      travelled = 0
    }
    travelled += delta
    if (Math.abs(travelled) < STEP_DISTANCE) {
      return 0
    }
    const step = travelled > 0 ? 1 : -1
    travelled = 0
    lockedUntil = now + MIN_LOCK_MS
    return step
  }
}

function canScroll(element: Element, delta: number): boolean {
  const { overflowY } = getComputedStyle(element)
  if (overflowY !== 'auto' && overflowY !== 'scroll') {
    return false
  }
  if (delta > 0) {
    return element.scrollTop + element.clientHeight < element.scrollHeight - 1
  }
  return element.scrollTop > 0
}

function scrollableAncestor(from: Element | null, delta: number): Element | null {
  for (let node = from; node; node = node.parentElement) {
    if (canScroll(node, delta)) {
      return node
    }
  }
  return null
}

export function useCommentDraftsStackWheel(
  ref: React.RefObject<HTMLElement | null>,
  enabled: boolean,
  onStep: (step: 1 | -1) => void
): void {
  const onStepRef = useRef(onStep)
  onStepRef.current = onStep
  useEffect(() => {
    const element = ref.current
    if (!element || !enabled) {
      return
    }
    const stepper = createWheelStepper()
    const onWheel = (event: WheelEvent): void => {
      const target = event.target instanceof Element ? event.target : null
      if (
        event.ctrlKey ||
        target?.closest('[contenteditable="true"], textarea, input, [role="menu"]')
      ) {
        return
      }
      const horizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY)
      const delta = horizontal ? event.deltaX : event.deltaY
      // A tall draft scrolls normally first; the deck only flips once its edge is reached.
      if (!horizontal && scrollableAncestor(target, delta)) {
        return
      }
      event.preventDefault()
      const step = stepper(delta, performance.now())
      if (step !== 0) {
        onStepRef.current(step)
      }
    }
    element.addEventListener('wheel', onWheel, { passive: false })
    return () => element.removeEventListener('wheel', onWheel)
  }, [ref, enabled])
}
