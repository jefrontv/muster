// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createSiteSetupRunner } from './site-setup-runner'
import { REPO_SOURCE, choices, fakeApi, type Calls } from './site-setup-runner.test.fixtures'

const { track } = vi.hoisted(() => ({ track: vi.fn() }))
vi.mock('@/lib/telemetry', () => ({ track }))
vi.mock('./last-local-stack-choice', () => ({ rememberLocalStackChoice: vi.fn() }))

function events(name: string): unknown[] {
  return track.mock.calls.filter(([event]) => event === name).map(([, props]) => props)
}

describe('site setup runner telemetry', () => {
  let calls: Calls
  beforeEach(() => {
    calls = []
    track.mockClear()
  })

  it('reports the start, every step and one finished event for a clean run', async () => {
    await createSiteSetupRunner(fakeApi({ calls })).start(REPO_SOURCE, choices())

    expect(events('site_setup_started')).toEqual([{ entry: 'wizard' }])
    expect(events('site_setup_step')).toEqual([
      expect.objectContaining({ step: 'clone', result: 'ok', duration: 'lt1s' }),
      expect.objectContaining({ step: 'register', result: 'ok' }),
      expect.objectContaining({ step: 'serve', result: 'ok' }),
      expect.objectContaining({ step: 'https', result: 'ok' })
    ])
    expect(events('site_setup_finished')).toEqual([expect.objectContaining({ result: 'ok' })])
  })

  it('reports a failed step with its class and a failed finish', async () => {
    await createSiteSetupRunner(fakeApi({ calls, migrationOk: false })).start(
      REPO_SOURCE,
      choices()
    )

    const serve = events('site_setup_step').find(
      (props) => (props as { step: string }).step === 'serve'
    )
    expect(serve).toMatchObject({ result: 'failed', failure_class: 'conflict' })
    expect(JSON.stringify(track.mock.calls)).not.toContain('flex.local')
    expect(events('site_setup_finished')).toEqual([expect.objectContaining({ result: 'failed' })])
  })
})
