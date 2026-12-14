import { describe, expect, it } from 'vitest'
import { createEmptySiteEnvironment, type Site } from '../../shared/site-types'
import { buildSiteToolPlan, canStartRun } from './site-run-plan'

const site = {
  id: 'site-1',
  activeEnvironment: 'production',
  environments: {
    production: { ...createEmptySiteEnvironment(), hostname: 'web', username: 'deploy' }
  },
  customSteps: []
} as unknown as Site

const plan = (remote: boolean, locked: boolean) =>
  buildSiteToolPlan({
    site,
    group: 'deploy',
    branch: null,
    requestedEnvironment: 'production',
    hasSshSecret: () => true,
    isEnvironmentLocked: () => locked,
    pathExists: true,
    step: { key: 'ssh-command', label: 'Run', remote }
  })

describe('environment-locked blocker', () => {
  it('blocks a remote step and cannot be confirmed past', () => {
    const locked = plan(true, true)
    expect(locked.blockedBy).toEqual(['environment-locked'])
    expect(locked.confirmable).toBe(false)
    expect(canStartRun(locked, true)).toBe(false)
  })

  it('leaves local-only work alone', () => {
    expect(plan(false, true).blockedBy).toEqual([])
  })

  it('does nothing when unlocked', () => {
    expect(canStartRun(plan(true, false), false)).toBe(true)
  })
})
