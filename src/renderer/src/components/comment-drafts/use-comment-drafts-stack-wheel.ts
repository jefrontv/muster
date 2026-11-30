// Wheel and trackpad gestures page the draft deck: distance travelled maps to cards, so a fling moves several.
import type React from 'react'
import { useEffect, useRef } from 'react'

const CARD_DISTANCE = 80
// Caps how fast a hard fling deals cards so each shuffle stays readable.
const MIN_INTERVAL_MS = 170
// A pause this long ends the gesture; leftover distance must not carry into the next one.
const GESTURE_GAP_MS = 220

export type WheelStepper = (delta: number, now: number) => 1 | -1 | 0

export function createWheelStepper(): WheelStepper {
  let travelled = 0
  let lastEventAt = -Infinity
  let lastStepAt = -Infinity
  return (delta, now) => {
    if (now - lastEventAt > GESTURE_GAP_MS || Math.sign(delta) !== Math.sign(travelled)) {
      travelled = 0
    }
    lastEventAt = now
    travelled += delta
    if (Math.abs(travelled) < CARD_DISTANCE || now - lastStepAt < MIN_INTERVAL_MS) {
      return 0
    }
    const step = travelled > 0 ? 1 : -1
    travelled -= step * CARD_DISTANCE
    lastStepAt = now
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

function scrollableWithin(from: Element | null, root: Element, delta: number): boolean {
  for (let node = from; node && node !== root; node = node.parentElement) {
    if (canScroll(node, delta)) {
      return true
    }
  }
  return false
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
      // A long draft scrolls its own body first; the deck pages once that edge is reached.
      if (!horizontal && scrollableWithin(target, element, delta)) {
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
