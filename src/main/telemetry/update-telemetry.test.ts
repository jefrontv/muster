import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { trackMock } = vi.hoisted(() => ({ trackMock: vi.fn() }))
vi.mock('./client', () => ({ track: trackMock }))

import { trackUpdateInstalled } from './update-telemetry'

describe('trackUpdateInstalled', () => {
  let file: string
  beforeEach(() => {
    trackMock.mockReset()
    file = join(mkdtempSync(join(tmpdir(), 'update-telemetry-')), 'telemetry-last-version.json')
  })

  it('records the first launch without reporting an update', () => {
    expect(trackUpdateInstalled(file, '1.16.6')).toBe(true)
    expect(trackMock).not.toHaveBeenCalled()
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({ version: '1.16.6' })
  })

  it('reports the version this launch replaced, once', () => {
    writeFileSync(file, JSON.stringify({ version: '1.16.5' }))
    expect(trackUpdateInstalled(file, '1.16.6')).toBe(true)
    // A warm launch of the same version.
    expect(trackUpdateInstalled(file, '1.16.6')).toBe(false)
    expect(trackMock).toHaveBeenCalledTimes(1)
    expect(trackMock).toHaveBeenCalledWith('update_installed', {
      from_version: '1.16.5',
      result: 'ok'
    })
  })

  it('ignores a stored value that is not a version', () => {
    writeFileSync(file, JSON.stringify({ version: '/Users/alice' }))
    trackUpdateInstalled(file, '1.16.6')
    expect(trackMock).not.toHaveBeenCalled()
  })
})
