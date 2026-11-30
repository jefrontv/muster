import { describe, expect, it } from 'vitest'
import { createWheelStepper } from './use-comment-drafts-stack-wheel'

describe('createWheelStepper', () => {
  it('flips once per gesture, ignoring trackpad momentum', () => {
    const step = createWheelStepper()
    expect(step(20, 0)).toBe(0)
    expect(step(25, 10)).toBe(1)
    // Momentum keeps arriving every 16ms well past the minimum lock.
    for (let t = 26; t < 900; t += 16) {
      expect(step(30, t)).toBe(0)
    }
    expect(step(50, 1200)).toBe(1)
  })

  it('lets a mouse wheel click past the lock flip again', () => {
    const step = createWheelStepper()
    expect(step(100, 0)).toBe(1)
    expect(step(100, 400)).toBe(1)
    expect(step(-100, 800)).toBe(-1)
  })

  it('starts over when the direction reverses', () => {
    const step = createWheelStepper()
    expect(step(30, 0)).toBe(0)
    expect(step(-30, 10)).toBe(0)
    expect(step(-15, 20)).toBe(-1)
  })
})
