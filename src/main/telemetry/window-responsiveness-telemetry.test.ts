import { EventEmitter } from 'node:events'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { trackMock } = vi.hoisted(() => ({ trackMock: vi.fn() }))
vi.mock('./client', () => ({ track: trackMock }))

import {
  _resetWindowResponsivenessForTests,
  reportUnrecoveredUnresponsive,
  watchWindowResponsiveness
} from './window-responsiveness-telemetry'

let marker = ''

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(1_000_000)
  trackMock.mockReset()
  _resetWindowResponsivenessForTests()
  marker = join(mkdtempSync(join(tmpdir(), 'muster-unresponsive-')), 'telemetry-unresponsive.json')
})

afterEach(() => vi.useRealTimers())

describe('window_unresponsive', () => {
  it('reports a recovered hang with its duration and clears the marker', () => {
    const window = new EventEmitter()
    watchWindowResponsiveness(window, marker)
    window.emit('unresponsive')
    expect(existsSync(marker)).toBe(true)
    vi.advanceTimersByTime(45_000)
    window.emit('responsive')
    expect(trackMock.mock.calls).toEqual([
      ['window_unresponsive', { duration: '30to120s', recovered: true }]
    ])
    expect(existsSync(marker)).toBe(false)
  })

  it('keeps the heartbeat marker when the window closes mid-hang', () => {
    const window = new EventEmitter()
    watchWindowResponsiveness(window, marker)
    window.emit('unresponsive')
    vi.advanceTimersByTime(60_000)
    window.emit('closed')
    expect(JSON.parse(readFileSync(marker, 'utf8'))).toEqual({
      startedAt: 1_000_000,
      lastSeenAt: 1_060_000
    })
    expect(trackMock).not.toHaveBeenCalled()
  })

  it('reports a leftover marker next launch as not recovered, once', () => {
    writeFileSync(marker, JSON.stringify({ startedAt: 0, lastSeenAt: 700_000 }))
    reportUnrecoveredUnresponsive(marker)
    reportUnrecoveredUnresponsive(marker)
    expect(trackMock.mock.calls).toEqual([
      ['window_unresponsive', { duration: 'gt10m', recovered: false }]
    ])
  })

  it('caps reports at five per session', () => {
    const window = new EventEmitter()
    watchWindowResponsiveness(window, null)
    for (let i = 0; i < 7; i += 1) {
      window.emit('unresponsive')
      window.emit('responsive')
    }
    expect(trackMock).toHaveBeenCalledTimes(5)
  })
})
