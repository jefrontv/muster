import { describe, expect, it } from 'vitest'
import {
  formatByteSize,
  formatDuration,
  formatResponseBody,
  responseHeader,
  responseLanguage,
  statusTone
} from './request-response-view'

describe('responseLanguage', () => {
  it('prefers the content type', () => {
    expect(responseLanguage('application/problem+json; charset=utf-8', '')).toBe('json')
    expect(responseLanguage('text/html', '{')).toBe('html')
    expect(responseLanguage('application/rss+xml', '')).toBe('xml')
    expect(responseLanguage('text/css', '')).toBe('css')
    expect(responseLanguage('application/javascript', '')).toBe('javascript')
  })

  it('sniffs the body without a useful content type', () => {
    expect(responseLanguage(null, '  [1,2]')).toBe('json')
    expect(responseLanguage('text/plain', '<!DOCTYPE html><html>')).toBe('html')
    expect(responseLanguage(null, '<?xml version="1.0"?>')).toBe('xml')
    expect(responseLanguage(null, 'hello')).toBe('plaintext')
  })
})

describe('formatResponseBody', () => {
  it('pretty-prints valid JSON only', () => {
    expect(formatResponseBody('{"a":[1]}', 'json')).toBe('{\n  "a": [\n    1\n  ]\n}')
    expect(formatResponseBody('{"a":', 'json')).toBe('{"a":')
    expect(formatResponseBody('{"a":1}', 'plaintext')).toBe('{"a":1}')
  })
})

describe('formatting', () => {
  it('formats sizes, durations and tones', () => {
    expect(formatByteSize(512)).toBe('512 B')
    expect(formatByteSize(1536)).toBe('1.5 KB')
    expect(formatByteSize(20 * 1024)).toBe('20 KB')
    expect(formatByteSize(3 * 1024 * 1024)).toBe('3.0 MB')
    expect(formatDuration(42.4)).toBe('42 ms')
    expect(formatDuration(1234)).toBe('1.23 s')
    expect([200, 304, 404, 500, 0].map(statusTone)).toEqual([
      'success',
      'info',
      'attention',
      'danger',
      'danger'
    ])
  })

  it('finds headers case-insensitively', () => {
    expect(
      responseHeader([{ name: 'Content-Type', value: 'a', enabled: true }], 'content-type')
    ).toBe('a')
    expect(responseHeader([], 'x')).toBeNull()
  })
})
