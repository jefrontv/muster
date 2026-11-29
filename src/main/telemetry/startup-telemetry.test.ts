import { beforeEach, describe, expect, it, vi } from 'vitest'

const { trackMock, milestones, listeners } = vi.hoisted(() => ({
  trackMock: vi.fn(),
  milestones: new Map<string, number>(),
  listeners: new Set<() => void>()
}))
vi.mock('./client', () => ({ track: trackMock }))
vi.mock('../startup/startup-diagnostics', () => ({
  startupMilestoneAt: (event: string) => milestones.get(event),
  onStartupMilestone: (listener: () => void) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }
}))

import { watchStartupTiming } from './startup-telemetry'

function reach(event: string, at: number): void {
  milestones.set(event, at)
  for (const listener of listeners) {
    listener()
  }
}

describe('watchStartupTiming', () => {
  beforeEach(() => {
    trackMock.mockReset()
    milestones.clear()
    listeners.clear()
  })

  it('sends once every milestone is in, using the later interactive one', () => {
    watchStartupTiming(true)
    reach('ready-to-show', 800)
    reach('did-finish-load', 1_200)
    expect(trackMock).not.toHaveBeenCalled()
    reach('first-window-startup-services-ready', 6_000)
    reach('did-finish-load', 9_000)
    expect(trackMock.mock.calls).toEqual([
      ['app_startup_timed', { ready_to_show: 'lt1s', first_interactive: '5to30s', cold: true }]
    ])
    expect(listeners.size).toBe(0)
  })

  it('sends at once when the milestones already happened', () => {
    milestones.set('ready-to-show', 2_000)
    milestones.set('did-finish-load', 2_500)
    milestones.set('first-window-startup-services-ready', 3_000)
    watchStartupTiming(false)
    expect(trackMock).toHaveBeenCalledWith('app_startup_timed', {
      ready_to_show: '1to5s',
      first_interactive: '1to5s',
      cold: false
    })
    expect(listeners.size).toBe(0)
  })
})
