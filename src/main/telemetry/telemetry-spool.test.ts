import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TELEMETRY_SPOOL_FILE, appendSpooledEvent, drainSpool } from './telemetry-spool'

let dir = ''
let spool = ''

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'muster-spool-'))
  spool = join(dir, TELEMETRY_SPOOL_FILE)
})

afterEach(() => rmSync(dir, { recursive: true, force: true }))

describe('telemetry spool', () => {
  it('round-trips site events and removes the spool once drained', () => {
    appendSpooledEvent(spool, 'site_run_finished', { result: 'ok' })
    appendSpooledEvent(spool, 'site_ssh_connect_failed', { stage: 'dns' })
    const track = vi.fn()
    expect(drainSpool(spool, track)).toBe(2)
    expect(track.mock.calls).toEqual([
      ['site_run_finished', { result: 'ok' }],
      ['site_ssh_connect_failed', { stage: 'dns' }]
    ])
    expect(readdirSync(dir)).toEqual([])
  })

  it('ignores events that are not spoolable, on write and on drain', () => {
    appendSpooledEvent(spool, 'app_opened', {})
    expect(existsSync(spool)).toBe(false)
    writeFileSync(
      spool,
      '{"name":"app_opened","props":{}}\n{"name":"site_run_finished","props":{}}\n{torn'
    )
    const track = vi.fn()
    expect(drainSpool(spool, track)).toBe(1)
    expect(track).toHaveBeenCalledWith('site_run_finished', {})
  })

  it('stops appending past the size cap', () => {
    writeFileSync(spool, 'x'.repeat(300 * 1024))
    appendSpooledEvent(spool, 'site_run_finished', { result: 'ok' })
    const track = vi.fn()
    drainSpool(spool, track)
    expect(track).not.toHaveBeenCalled()
  })

  it('drains nothing when there is no spool', () => {
    expect(drainSpool(spool, vi.fn())).toBe(0)
  })
})
