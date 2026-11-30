import { describe, expect, it } from 'vitest'
import { createWheelStepper, deckCardPose, PEEK_COUNT } from './comment-drafts-deck-motion'

describe('comment drafts deck motion', () => {
  it('turns a long fling into several cards, no faster than the interval', () => {
    const step = createWheelStepper()
    let moved = 0
    for (let t = 0; t < 1000; t += 16) {
      moved += step(40, t) === 1 ? 1 : 0
    }
    expect(moved).toBeGreaterThan(3)
    expect(moved).toBeLessThanOrEqual(Math.ceil(1000 / 90))
  })

  it('drops leftover distance after a pause or a reversal', () => {
    const step = createWheelStepper()
    expect(step(50, 0)).toBe(0)
    expect(step(20, 400)).toBe(0)
    expect(step(-50, 420)).toBe(0)
    expect(step(-20, 440)).toBe(-1)
  })

  it('bottom-aligns pile cards under the front card and hides the rest', () => {
    expect(deckCardPose(1, 14, 300, 200).transform).toContain('translateY(114px)')
    expect(deckCardPose(1, 14, 300, 200).cover).toBe(1)
    expect(deckCardPose(0, 14, 300, 300).cover).toBe(0)
    expect(deckCardPose(PEEK_COUNT + 1, 14, 300, 300).opacity).toBe(0)
    expect(deckCardPose(-1, 14, 300, 300).zIndex).toBeGreaterThan(
      deckCardPose(0, 14, 300, 300).zIndex
    )
  })
})
