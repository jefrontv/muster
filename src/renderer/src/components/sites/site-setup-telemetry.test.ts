import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { SiteSetupSource } from './site-setup-choices'
import {
  trackManualSiteSetup,
  trackSiteSetupFinished,
  trackSiteSetupStarted,
  trackSiteSetupStep
} from './site-setup-telemetry'

const { track } = vi.hoisted(() => ({ track: vi.fn() }))
vi.mock('@/lib/telemetry', () => ({ track }))

const LINK_SOURCE = {
  kind: 'link',
  pending: {},
  target: { kind: 'clone', root: '/Sites', cloneUrl: 'git@bitbucket.org:team/site.git' }
} as unknown as SiteSetupSource

describe('site setup telemetry', () => {
  beforeEach(() => track.mockClear())

  it('maps link sources to deep_link and the rest to wizard', () => {
    trackSiteSetupStarted(LINK_SOURCE)
    trackSiteSetupStarted({ kind: 'site', siteId: 's1' })
    expect(track.mock.calls).toEqual([
      ['site_setup_started', { entry: 'deep_link' }],
      ['site_setup_started', { entry: 'wizard' }]
    ])
  })

  it('reports a skipped step and a failed one without its message', () => {
    trackSiteSetupStep('https', Date.now(), { state: 'skipped' })
    trackSiteSetupStep('clone', Date.now() - 10_000, {
      error: new Error('Permission denied (publickey) for secret-host')
    })
    expect(track.mock.calls).toEqual([
      ['site_setup_step', { step: 'https', result: 'skipped', duration: 'lt1s' }],
      [
        'site_setup_step',
        { step: 'clone', result: 'failed', failure_class: 'auth', duration: '5to30s' }
      ]
    ])
  })

  it('reports finished with the clone provider and maps cancellation', () => {
    trackSiteSetupFinished(LINK_SOURCE)
    trackSiteSetupFinished(LINK_SOURCE, new Error('Clone cancelled'))
    expect(track.mock.calls).toEqual([
      ['site_setup_finished', { result: 'ok', clone_provider: 'bitbucket' }],
      ['site_setup_finished', { result: 'cancelled', clone_provider: 'bitbucket' }]
    ])
  })

  it('reports a manual add as a started and finished pair', () => {
    trackManualSiteSetup(false)
    expect(track.mock.calls).toEqual([
      ['site_setup_started', { entry: 'manual' }],
      ['site_setup_finished', { result: 'failed', clone_provider: 'none' }]
    ])
  })
})
