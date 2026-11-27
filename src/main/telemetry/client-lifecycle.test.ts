import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  _enableTransportForTests,
  _setShuttingDownForTests,
  _setSinkForTests,
  answerTelemetryNotice,
  resetInstallId,
  setOptIn,
  shutdownTelemetry
} from './client'
import {
  BASE_COMMON,
  cleanupTelemetryClientTest,
  makeMockSink,
  setupTelemetryClientTest,
  type MockSink,
  type TelemetryClientTestState
} from './client-test-harness'

vi.mock('electron', () => ({
  app: { getVersion: () => '1.0.0', getLocale: () => 'en', getPath: () => '/tmp' },
  net: { fetch: vi.fn() }
}))

describe('setOptIn()', () => {
  let state: TelemetryClientTestState
  let mock: MockSink

  beforeEach(() => {
    state = setupTelemetryClientTest()
    mock = state.mock
  })

  afterEach(() => {
    cleanupTelemetryClientTest(state.envStash)
  })

  it('persists the opt-out and still enqueues telemetry_opted_out once', async () => {
    await setOptIn('settings', false)
    expect(state.settings.telemetry?.optedIn).toBe(false)
    expect(mock.names()).toEqual(['telemetry_opted_out'])
  })

  it('sends nothing on opt-out when the user was not opted in before', async () => {
    state.settings.telemetry!.noticeVersion = undefined
    await setOptIn('settings', false)
    expect(mock.enqueue).not.toHaveBeenCalled()
  })

  it('fires telemetry_opted_in without app_opened for settings opt-in', async () => {
    state.settings.telemetry!.optedIn = false
    await setOptIn('settings', true)
    expect(mock.names()).toEqual(['telemetry_opted_in'])
  })

  it('drops telemetry_opted_in silently when the transport is off', async () => {
    state.settings.telemetry!.optedIn = false
    _setSinkForTests(null)
    _enableTransportForTests(false)
    await setOptIn('settings', true)
    expect(mock.enqueue).not.toHaveBeenCalled()
  })
})

describe('answerTelemetryNotice()', () => {
  let state: TelemetryClientTestState
  let mock: MockSink

  beforeEach(() => {
    state = setupTelemetryClientTest({
      optedIn: true,
      installId: BASE_COMMON.install_id,
      existedBeforeTelemetryRelease: false
    })
    mock = state.mock
  })

  afterEach(() => {
    cleanupTelemetryClientTest(state.envStash)
  })

  it('keeping sharing on records the notice and starts sending', async () => {
    await answerTelemetryNotice(true)
    expect(state.settings.telemetry).toMatchObject({ optedIn: true, noticeVersion: 1 })
    expect(mock.names()).toEqual(['telemetry_opted_in', 'app_opened'])
  })

  it('turning sharing off records the notice and sends nothing at all', async () => {
    await answerTelemetryNotice(false)
    expect(state.settings.telemetry).toMatchObject({ optedIn: false, noticeVersion: 1 })
    expect(mock.enqueue).not.toHaveBeenCalled()
  })
})

describe('resetInstallId()', () => {
  let state: TelemetryClientTestState

  beforeEach(() => {
    state = setupTelemetryClientTest()
  })

  afterEach(() => {
    cleanupTelemetryClientTest(state.envStash)
  })

  it('stores a new random UUID', () => {
    const next = resetInstallId()
    expect(next).toMatch(/^[0-9a-f-]{36}$/)
    expect(next).not.toBe(BASE_COMMON.install_id)
    expect(state.settings.telemetry?.installId).toBe(next)
  })
})

describe('shutdownTelemetry()', () => {
  afterEach(() => {
    _setShuttingDownForTests(false)
    _setSinkForTests(null)
  })

  it('sets the shutdown gate and flushes the sink with a 2s cap', async () => {
    const mock = makeMockSink()
    _setSinkForTests(mock)
    _setShuttingDownForTests(false)
    await shutdownTelemetry()
    expect(mock.shutdown).toHaveBeenCalledWith(2_000)
  })

  it('is a no-op when no sink is initialized', async () => {
    _setSinkForTests(null)
    await expect(shutdownTelemetry()).resolves.toBeUndefined()
  })
})
