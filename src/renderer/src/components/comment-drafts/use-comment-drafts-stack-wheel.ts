// Wheel and trackpad gestures page the draft deck, one card per notch of travel.
import type React from 'react'
import { useEffect, useRef } from 'react'
import { createWheelStepper } from './comment-drafts-deck-motion'

/** Elements marked data-deck-scroll scroll their own content before the deck pages. */
function bodyCanScroll(target: Element | null, delta: number): boolean {
  const body = target?.closest<HTMLElement>('[data-deck-scroll]')
  if (!body || body.scrollHeight <= body.clientHeight) {
    return false
  }
  return delta > 0 ? body.scrollTop + body.clientHeight < body.scrollHeight - 1 : body.scrollTop > 0
}

export function useCommentDraftsStackWheel(
  ref: React.RefObject<HTMLElement | null>,
  enabled: boolean,
  onStep: (step: 1 | -1) => void
): void {
  const onStepRef = useRef(onStep)
  useEffect(() => {
    onStepRef.current = onStep
  })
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
      if (!horizontal && bodyCanScroll(target, delta)) {
        return
      }
      event.preventDefault()
      const step = stepper(delta, event.timeStamp)
      if (step !== 0) {
        onStepRef.current(step)
      }
    }
    element.addEventListener('wheel', onWheel, { passive: false })
    return () => element.removeEventListener('wheel', onWheel)
  }, [ref, enabled])
}
