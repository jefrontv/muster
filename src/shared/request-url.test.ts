import { describe, expect, it } from 'vitest'
import { composeRequestUrl, mergeParsedQueryParams, splitRequestUrl } from './request-url'

describe('splitRequestUrl', () => {
  it('keeps names and values exactly as typed', () => {
    expect(splitRequestUrl('https://a.test/x?q=a%20b&flag&empty=')).toEqual({
      base: 'https://a.test/x',
      params: [
        { name: 'q', value: 'a%20b', enabled: true },
        { name: 'flag', value: '', enabled: true },
        { name: 'empty', value: '', enabled: true }
      ]
    })
  })

  it('returns the whole text as base without a query', () => {
    expect(splitRequestUrl('{{baseUrl}}/users')).toEqual({ base: '{{baseUrl}}/users', params: [] })
  })
})

describe('composeRequestUrl', () => {
  const params = [
    { name: 'a', value: '1', enabled: true },
    { name: 'b', value: '2', enabled: false },
    { name: 'c', value: '', enabled: true }
  ]

  it('appends only enabled params', () => {
    expect(composeRequestUrl('https://a.test', params)).toBe('https://a.test?a=1&c')
  })

  it('merges with a query already on the base', () => {
    expect(composeRequestUrl('https://a.test?x=1', params)).toBe('https://a.test?x=1&a=1&c')
    expect(composeRequestUrl('https://a.test?', params)).toBe('https://a.test?a=1&c')
  })

  it('returns the base untouched with nothing enabled', () => {
    expect(composeRequestUrl('https://a.test', [])).toBe('https://a.test')
  })
})

describe('mergeParsedQueryParams', () => {
  it('keeps rows the user switched off after the parsed ones', () => {
    const off = { name: 'off', value: '1', enabled: false }
    const parsed = [{ name: 'q', value: '2', enabled: true }]
    expect(
      mergeParsedQueryParams(parsed, [{ name: 'old', value: '', enabled: true }, off])
    ).toEqual([...parsed, off])
  })
})
