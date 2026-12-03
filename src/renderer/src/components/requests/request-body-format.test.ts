// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { formatRequestBodyText, requestBodyFormat } from './request-body-format'
import { soapRequestStarter } from './soap-request-template'
import { xmlResponseDisplay, XML_VIEW_MAX_CHARS } from './xml-response-view'

describe('requestBodyFormat', () => {
  it('formats JSON bodies and raw XML or JSON content types', () => {
    expect(requestBodyFormat({ kind: 'json', text: '' })).toBe('json')
    expect(requestBodyFormat({ kind: 'raw', contentType: 'text/xml', text: '' })).toBe('xml')
    expect(
      requestBodyFormat({
        kind: 'raw',
        contentType: 'application/soap+xml; charset=utf-8',
        text: ''
      })
    ).toBe('xml')
    expect(requestBodyFormat({ kind: 'raw', contentType: 'application/json', text: '' })).toBe(
      'json'
    )
    expect(requestBodyFormat({ kind: 'raw', contentType: 'text/plain', text: '' })).toBeNull()
    expect(requestBodyFormat({ kind: 'none' })).toBeNull()
  })
})

describe('formatRequestBodyText', () => {
  it('pretty-prints JSON with two spaces', () => {
    expect(formatRequestBodyText('{"a":[1,2]}', 'json')).toBe('{\n  "a": [\n    1,\n    2\n  ]\n}')
  })

  it('pretty-prints XML and keeps entities and {{variables}}', () => {
    expect(formatRequestBodyText('<a><b>{{id}} &amp; more</b></a>', 'xml')).toBe(
      '<a>\n  <b>{{id}} &amp; more</b>\n</a>'
    )
  })

  it('returns null when the body does not parse', () => {
    expect(formatRequestBodyText('{"a":', 'json')).toBeNull()
    expect(formatRequestBodyText('<a>', 'xml')).toBeNull()
    expect(formatRequestBodyText('  ', 'json')).toBeNull()
  })

  it('formats the SOAP starter envelope without changing it', () => {
    const starter = soapRequestStarter()
    expect(starter.body.kind).toBe('raw')
    const text = starter.body.kind === 'raw' ? starter.body.text : ''
    expect(formatRequestBodyText(text, 'xml')).toBe(
      text.replace('<soap:Body>\n  </soap:Body>', '<soap:Body/>')
    )
  })
})

describe('xmlResponseDisplay', () => {
  const xml = '<a><b>1</b></a>'

  it('shows pretty XML, raw text or JSON', () => {
    expect(xmlResponseDisplay(xml, 'pretty')).toEqual({
      text: '<a>\n  <b>1</b>\n</a>',
      language: 'xml',
      fallback: null
    })
    expect(xmlResponseDisplay(xml, 'raw').text).toBe(xml)
    expect(xmlResponseDisplay(xml, 'json')).toEqual({
      text: '{\n  "a": {\n    "b": "1"\n  }\n}',
      language: 'json',
      fallback: null
    })
  })

  it('falls back to raw for malformed or very large bodies', () => {
    expect(xmlResponseDisplay('<a>', 'json')).toEqual({
      text: '<a>',
      language: 'xml',
      fallback: 'notWellFormed'
    })
    const large = `<a>${'x'.repeat(XML_VIEW_MAX_CHARS)}</a>`
    expect(xmlResponseDisplay(large, 'pretty').fallback).toBe('tooLarge')
  })
})
