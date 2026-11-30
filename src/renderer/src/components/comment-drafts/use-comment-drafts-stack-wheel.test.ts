import { describe, expect, it } from 'vitest'
import { createWheelStepper } from './use-comment-drafts-stack-wheel'

describe('createWheelStepper', () => {
  it('turns a long fling into several cards, no faster than the interval', () => {
    const step = createWheelStepper()
    const steps: number[] = []
    for (let t = 0; t < 1000; t += 16) {
      steps.push(step(40, t))
    }
    const moved = steps.filter((value) => value === 1).length
    expect(moved).toBeGreaterThan(2)
    expect(moved).toBeLessThanOrEqual(Math.ceil(1000 / 170))
  })

  it('needs a card of distance before the first step', () => {
    const step = createWheelStepper()
    expect(step(50, 0)).toBe(0)
    expect(step(40, 16)).toBe(1)
  })

  it('drops leftover distance after a pause or a reversal', () => {
    const step = createWheelStepper()
    expect(step(70, 0)).toBe(0)
    expect(step(20, 400)).toBe(0)
    expect(step(-70, 420)).toBe(0)
    expect(step(-20, 440)).toBe(-1)
  })
})
