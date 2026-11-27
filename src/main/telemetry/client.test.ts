// End-to-end behavior of the track() wrapper against a mock sink. These tests
// pin the enqueued payload, shutdown gating, burst caps, consent order, and the
// per-session event ceiling.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Store } from '../persistence'
import { _setShuttingDownForTests, track, trackAppOpenedOnce } from './client'
import {
  BASE_COMMON,
  cleanupTelemetryClientTest,
  setupTelemetryClientTest,
  type MockSink,
  type TelemetryClientTestState
} from './client-test-harness'

vi.mock('electron', () => ({
  app: { getVersion: () => '1.0.0', getLocale: () => 'en', getPath: () => '/tmp' },
  net: { fetch: vi.fn() }
}))

describe('track()', () => {
  let state: TelemetryClientTestState
  let mock: MockSink
  let store: Store

  beforeEach(() => {
    state = setupTelemetryClientTest()
    mock = state.mock
    store = state.store
  })

  afterEach(() => {
    cleanupTelemetryClientTest(state.envStash)
  })

  it('enqueues a valid event with session, sequence and validated props only', () => {
    track('workspace_created', { source: 'command_palette', from_existing_branch: true })
    track('app_opened', {})
    expect(mock.enqueue).toHaveBeenCalledTimes(2)
    const [first] = mock.enqueue.mock.calls[0]!
    expect(first.name).toBe('workspace_created')
    expect(first.session_id).toBe(BASE_COMMON.session_id)
    expect(first.props).toEqual({ source: 'command_palette', from_existing_branch: true })
    expect(Number.isNaN(Date.parse(first.ts))).toBe(false)
    const [second] = mock.enqueue.mock.calls[1]!
    expect(second.seq).toBe(first.seq + 1)
  })

  it('never puts install identity or common props inside event props', () => {
    track('app_opened', {})
    const [event] = mock.enqueue.mock.calls[0]!
    expect(Object.keys(event.props)).not.toContain('install_id')
    expect(Object.keys(event.props)).not.toContain('app_version')
  })

  it('respects the shutdown gate', () => {
    _setShuttingDownForTests(true)
    track('app_opened', {})
    expect(mock.enqueue).not.toHaveBeenCalled()
  })

  it('drops everything until the usage-data notice is answered', () => {
    state.settings.telemetry = {
      optedIn: true,
      installId: BASE_COMMON.install_id,
      existedBeforeTelemetryRelease: false
    }
    track('app_opened', {})
    expect(mock.enqueue).not.toHaveBeenCalled()
  })

  // Core security-ordering invariant: a compromised renderer of an opted-out
  // user should not be able to burn consent-resolve CPU. The observable signal
  // is store.getSettings(), which resolveConsent calls once per evaluation.
  it('burst cap runs BEFORE consent resolve', () => {
    ;(store.getSettings as ReturnType<typeof vi.fn>).mockReturnValue({
      telemetry: {
        optedIn: false,
        installId: BASE_COMMON.install_id,
        existedBeforeTelemetryRelease: false
      }
    })
    for (let i = 0; i < 30; i++) {
      track('app_opened', {})
    }
    const callsAtBoundary = (store.getSettings as ReturnType<typeof vi.fn>).mock.calls.length
    for (let i = 0; i < 20; i++) {
      track('app_opened', {})
    }
    expect((store.getSettings as ReturnType<typeof vi.fn>).mock.calls.length).toBe(callsAtBoundary)
    expect(mock.enqueue).not.toHaveBeenCalled()
  })

  it('enforces per-event burst cap (30 per minute default)', () => {
    for (let i = 0; i < 50; i++) {
      track('app_opened', {})
    }
    expect(mock.enqueue).toHaveBeenCalledTimes(30)
  })

  it('enforces the per-session 1000-event global ceiling across event names', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-05-03T00:00:00Z'))
    // Advance time between calls so the per-event token buckets refill; the
    // only remaining cap is the session ceiling.
    for (let i = 0; i < 1500; i++) {
      vi.advanceTimersByTime(10_000)
      track('app_opened', {})
    }
    expect(mock.enqueue).toHaveBeenCalledTimes(1000)
    vi.useRealTimers()
  })

  it('drops invalid events before enqueueing', () => {
    track('agent_error', {
      error_class: 'unknown',
      agent_kind: 'claude-code',
      error_message: 'leaked message'
    } as never)
    expect(mock.enqueue).not.toHaveBeenCalled()
  })

  it('trackAppOpenedOnce emits app_opened at most once per session', () => {
    trackAppOpenedOnce()
    trackAppOpenedOnce()
    expect(mock.names()).toEqual(['app_opened'])
  })
})
