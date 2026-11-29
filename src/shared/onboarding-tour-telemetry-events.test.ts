import { describe, expect, it } from 'vitest'
import { eventSchemas } from './telemetry-events'

describe('onboarding tour telemetry schemas', () => {
  it('keeps accepting historical onboarding tour step telemetry', () => {
    expect(
      eventSchemas.onboarding_step_viewed.safeParse({
        step: 6,
        value_kind: 'tour'
      }).success
    ).toBe(true)
    expect(
      eventSchemas.onboarding_step_skipped.safeParse({
        step: 6,
        value_kind: 'tour',
        duration_ms: 1200,
        advanced_via: 'button'
      }).success
    ).toBe(true)
  })

  it('rejects invalid semantic value_kind on viewed and skipped steps', () => {
    expect(
      eventSchemas.onboarding_step_viewed.safeParse({
        step: 6,
        value_kind: 'tour_intro'
      }).success
    ).toBe(false)
    expect(
      eventSchemas.onboarding_step_skipped.safeParse({
        step: 6,
        value_kind: 'tour_intro'
      }).success
    ).toBe(false)
  })
})
