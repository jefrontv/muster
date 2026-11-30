// Deck geometry and wheel stepping for the comment drafts stack. Motion is CSS transitions on
// transform/opacity only, so fast scrolling retargets on the compositor instead of re-laying out.
export const PEEK_COUNT = 3
export const REST_GAP = 14
export const FAN_GAP = 22
const LEAVE_RISE_PX = 48
const PILE_SHRINK = 0.05
const PILE_FADE = 0.22

export type DeckCardPose = {
  transform: string
  opacity: number
  zIndex: number
  /** Opacity of the cover that hides a pile card's body; only the front card is readable. */
  cover: number
}

/**
 * distance: offset from the front card (negative has been dealt away, positive is in the pile).
 * Pile cards sit bottom-aligned under the front card, one gap lower per step.
 */
export function deckCardPose(
  distance: number,
  gap: number,
  frontHeight: number,
  ownHeight: number
): DeckCardPose {
  if (distance < 0) {
    return {
      transform: `translateY(${-LEAVE_RISE_PX}px) scale(1.03)`,
      opacity: 0,
      zIndex: 60,
      cover: 0
    }
  }
  if (distance === 0) {
    return { transform: 'translateY(0px) scale(1)', opacity: 1, zIndex: 50, cover: 0 }
  }
  const visible = distance > PEEK_COUNT ? 0 : 1 - (distance - 1) * PILE_FADE
  return {
    transform: `translateY(${frontHeight - ownHeight + distance * gap}px) scale(${1 - distance * PILE_SHRINK})`,
    opacity: visible,
    zIndex: 50 - distance,
    cover: 1
  }
}

const STEP_DISTANCE = 60
// Caps how fast a hard fling deals cards; transitions retarget, so faster just blurs the cascade.
const MIN_INTERVAL_MS = 90
const GESTURE_GAP_MS = 200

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
    if (Math.abs(travelled) < STEP_DISTANCE || now - lastStepAt < MIN_INTERVAL_MS) {
      return 0
    }
    const step = travelled > 0 ? 1 : -1
    travelled -= step * STEP_DISTANCE
    lastStepAt = now
    return step
  }
}
