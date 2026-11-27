import { beforeEach, describe, expect, it, vi } from 'vitest'

const { trackMock, persistMock } = vi.hoisted(() => ({ trackMock: vi.fn(), persistMock: vi.fn() }))
vi.mock('./client', () => ({ track: trackMock, persistTelemetryQueueNow: persistMock }))

import {
  _resetErrorCaptureForTests,
  captureMainError,
  captureProcessGone,
  captureRendererError
} from './error-capture'
import { errorFingerprint } from './error-fingerprint'

const STACK = [
  'TypeError: cannot read x of undefined at /Users/alice/secret-project/file.ts',
  '    at loadThing (/Users/alice/app/out/main/index.js:120:7)',
  '    at async Promise.all (index 0)',
  '    at C:\\Users\\bob\\app\\out\\main\\index.js:88:3'
].join('\n')

describe('errorFingerprint', () => {
  it('is 16 hex chars and ignores install paths and line numbers', () => {
    const a = errorFingerprint({ name: 'TypeError', stack: STACK })
    const b = errorFingerprint({
      name: 'TypeError',
      stack: STACK.replaceAll('alice', 'carol').replace(':120:7', ':999:1')
    })
    expect(a).toMatch(/^[0-9a-f]{16}$/)
    expect(b).toBe(a)
  })

  it('separates different top frames', () => {
    const other = errorFingerprint({
      name: 'TypeError',
      stack: STACK.replace('loadThing', 'saveThing')
    })
    expect(other).not.toBe(errorFingerprint({ name: 'TypeError', stack: STACK }))
  })
})

describe('error capture', () => {
  beforeEach(() => {
    trackMock.mockReset()
    persistMock.mockReset()
    _resetErrorCaptureForTests()
  })

  it('sends a main exception once per fingerprint and persists before the process dies', () => {
    const error = Object.assign(new TypeError('boom /Users/alice/x'), { stack: STACK })
    captureMainError('uncaught_exception', error)
    captureMainError('uncaught_exception', error)
    expect(trackMock).toHaveBeenCalledTimes(1)
    const [name, props] = trackMock.mock.calls[0]!
    expect(name).toBe('error_captured')
    expect(props).toEqual({
      process: 'main',
      kind: 'uncaught_exception',
      reason: 'error',
      fingerprint: expect.stringMatching(/^[0-9a-f]{16}$/)
    })
    expect(JSON.stringify(props)).not.toContain('alice')
    expect(persistMock).toHaveBeenCalled()
  })

  it('maps process-gone reasons and process types', () => {
    captureProcessGone('child', 'GPU', 'launch-failed', 1)
    captureProcessGone('renderer', 'renderer', 'oom', null)
    captureProcessGone('child', 'Utility', 'something-new', 2)
    expect(
      trackMock.mock.calls.map(([, props]) => [props.process, props.kind, props.reason])
    ).toEqual([
      ['gpu', 'child_process_gone', 'launch_failed'],
      ['renderer', 'render_process_gone', 'oom'],
      ['utility', 'child_process_gone', 'other']
    ])
  })

  it('sends renderer boundary errors as fingerprints only', () => {
    captureRendererError('react_boundary', { name: 'Error', stack: STACK, boundaryId: 'app-root' })
    expect(trackMock.mock.calls[0]![1]).toMatchObject({
      process: 'renderer',
      kind: 'react_boundary'
    })
  })
})
