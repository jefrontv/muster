import { describe, expect, it } from 'vitest'
import { buildRequestMessage, encodeRequestForm } from './request-message'

const base = { url: 'https://a.test/x', headers: [], queryParams: [] }

describe('buildRequestMessage', () => {
  it('adds a JSON content type and skips disabled or blank headers', () => {
    const message = buildRequestMessage({
      ...base,
      method: 'POST',
      headers: [
        { name: ' X-One ', value: '1', enabled: true },
        { name: 'X-Off', value: '2', enabled: false },
        { name: ' ', value: '3', enabled: true }
      ],
      queryParams: [{ name: 'q', value: 'v', enabled: true }],
      body: { kind: 'json', text: '{"a":1}' }
    })
    expect(message).toEqual({
      method: 'POST',
      url: 'https://a.test/x?q=v',
      headers: [
        ['X-One', '1'],
        ['Content-Type', 'application/json']
      ],
      body: '{"a":1}'
    })
  })

  it('keeps a content type the user set', () => {
    const message = buildRequestMessage({
      ...base,
      method: 'PUT',
      headers: [{ name: 'content-type', value: 'application/vnd.api+json', enabled: true }],
      body: { kind: 'json', text: '{}' }
    })
    expect(message.headers).toEqual([['content-type', 'application/vnd.api+json']])
  })

  it('url-encodes form fields and defaults raw bodies to text/plain', () => {
    const form = buildRequestMessage({
      ...base,
      method: 'POST',
      body: {
        kind: 'form',
        fields: [
          { name: 'a b', value: 'c&d', enabled: true },
          { name: 'off', value: 'x', enabled: false }
        ]
      }
    })
    expect(form.body).toBe('a+b=c%26d')
    expect(form.headers).toEqual([['Content-Type', 'application/x-www-form-urlencoded']])
    const raw = buildRequestMessage({
      ...base,
      method: 'POST',
      body: { kind: 'raw', contentType: '', text: 'hi' }
    })
    expect(raw.headers).toEqual([['Content-Type', 'text/plain']])
  })

  it('never sends a body with GET or HEAD', () => {
    const message = buildRequestMessage({
      ...base,
      method: 'GET',
      body: { kind: 'json', text: '{}' }
    })
    expect(message.body).toBeNull()
    expect(message.headers).toEqual([])
  })
})

describe('encodeRequestForm', () => {
  it('drops unnamed rows', () => {
    expect(encodeRequestForm([{ name: '', value: 'x', enabled: true }])).toBe('')
  })
})
