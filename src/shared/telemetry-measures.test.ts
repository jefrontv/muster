import { describe, expect, it } from 'vitest'
import {
  classifyFailure,
  countBucket,
  durationBucket,
  sessionLengthBucket,
  sizeBucket
} from './telemetry-measures'

function codeError(code: string, extra: Record<string, string> = {}): Error {
  return Object.assign(new Error('boom'), { code, ...extra })
}

describe('telemetry buckets', () => {
  it('buckets durations on the shared scale', () => {
    expect(
      [0, 999, 1000, 4999, 5000, 29_999, 30_000, 119_999, 120_000, 599_999, 600_000].map(
        durationBucket
      )
    ).toEqual([
      'lt1s',
      'lt1s',
      '1to5s',
      '1to5s',
      '5to30s',
      '5to30s',
      '30to120s',
      '30to120s',
      '2to10m',
      '2to10m',
      'gt10m'
    ])
  })

  it('buckets counts', () => {
    expect([-1, 0, 1, 2, 5, 6, 20, 21].map(countBucket)).toEqual([
      '0',
      '0',
      '1',
      '2to5',
      '2to5',
      '6to20',
      '6to20',
      'gt20'
    ])
  })

  it('buckets session lengths and sizes', () => {
    expect([59_999, 60_000, 600_000, 3_600_000, 14_400_000].map(sessionLengthBucket)).toEqual([
      'lt1m',
      '1to10m',
      '10to60m',
      '1to4h',
      'gt4h'
    ])
    expect([1024, 200 * 1024, 2 * 1024 * 1024, 5 * 1024 * 1024].map(sizeBucket)).toEqual([
      'lt100kb',
      '100kbto1mb',
      '1to4mb',
      'gt4mb'
    ])
  })
})

describe('classifyFailure', () => {
  it('reads error codes before messages', () => {
    expect(classifyFailure(codeError('ENOENT', { syscall: 'spawn git' }))).toBe('tool_missing')
    expect(classifyFailure(codeError('ENOENT'))).toBe('not_found')
    expect(classifyFailure(codeError('ETIMEDOUT'))).toBe('timeout')
    expect(classifyFailure(codeError('ECONNREFUSED'))).toBe('network')
    expect(classifyFailure(codeError('EACCES'))).toBe('permission')
    expect(classifyFailure(codeError('EEXIST'))).toBe('conflict')
    expect(classifyFailure(Object.assign(new Error('x'), { name: 'AbortError' }))).toBe('cancelled')
  })

  it('classifies common messages', () => {
    expect(classifyFailure(new Error('Permission denied (publickey).'))).toBe('auth')
    expect(classifyFailure(new Error('wp: command not found'))).toBe('tool_missing')
    expect(classifyFailure(new Error('Connection timed out'))).toBe('timeout')
    expect(classifyFailure(new Error('Could not resolve hostname example'))).toBe('network')
    expect(classifyFailure(new Error('mkdir: Permission denied'))).toBe('permission')
    expect(classifyFailure(new Error('Repository not found.'))).toBe('not_found')
    expect(classifyFailure(new Error('! [rejected] main -> main (non-fast-forward)'))).toBe(
      'conflict'
    )
    expect(classifyFailure(new Error('Setup cancelled'))).toBe('cancelled')
    expect(classifyFailure('something odd')).toBe('other')
    expect(classifyFailure(null)).toBe('other')
  })
})
