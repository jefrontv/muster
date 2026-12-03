// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { isXmlContentType, parseXmlDocument, prettyPrintXml } from './xml-response-format'

const SOAP_SAMPLE =
  '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body><ns2:apiGetEventsResponse xmlns:ns2="http://api.via.red61.com/"><value><id>7152:4539</id><title>22nd Theatresports</title><eventTags><id>7152:3</id><title>Family Friendly</title></eventTags></value><value><id>7152:4540</id><title>Other</title></value></ns2:apiGetEventsResponse></soap:Body></soap:Envelope>'

describe('isXmlContentType', () => {
  it('accepts XML types with parameters and any +xml suffix', () => {
    expect(isXmlContentType('text/xml; charset=utf-8')).toBe(true)
    expect(isXmlContentType('application/xml')).toBe(true)
    expect(isXmlContentType('application/soap+xml; charset=utf-8')).toBe(true)
    expect(isXmlContentType('application/atom+xml')).toBe(true)
  })

  it('rejects other types', () => {
    expect(isXmlContentType('application/json')).toBe(false)
    expect(isXmlContentType('text/html')).toBe(false)
    expect(isXmlContentType('application/xml-dtd')).toBe(false)
    expect(isXmlContentType(null)).toBe(false)
  })
})

describe('parseXmlDocument', () => {
  it('returns null for empty or malformed XML', () => {
    expect(parseXmlDocument('')).toBeNull()
    expect(parseXmlDocument('<a><b></a>')).toBeNull()
    expect(parseXmlDocument('not xml')).toBeNull()
  })

  it('keeps a real element named parsererror', () => {
    expect(parseXmlDocument('<a><parsererror/></a>')).not.toBeNull()
  })
})

describe('prettyPrintXml', () => {
  it('indents a SOAP envelope and keeps text-only elements on one line', () => {
    expect(prettyPrintXml(SOAP_SAMPLE, { decodeEntities: true })).toBe(
      [
        '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">',
        '  <soap:Body>',
        '    <ns2:apiGetEventsResponse xmlns:ns2="http://api.via.red61.com/">',
        '      <value>',
        '        <id>7152:4539</id>',
        '        <title>22nd Theatresports</title>',
        '        <eventTags>',
        '          <id>7152:3</id>',
        '          <title>Family Friendly</title>',
        '        </eventTags>',
        '      </value>',
        '      <value>',
        '        <id>7152:4540</id>',
        '        <title>Other</title>',
        '      </value>',
        '    </ns2:apiGetEventsResponse>',
        '  </soap:Body>',
        '</soap:Envelope>'
      ].join('\n')
    )
  })

  it('decodes entities for display', () => {
    const source = '<a note="1 &amp; 2"><b>Fish &amp; Chips &lt;3 &#9733; &#x41;</b></a>'
    expect(prettyPrintXml(source, { decodeEntities: true })).toBe(
      ['<a note="1 & 2">', '  <b>Fish & Chips <3 \u{2605} A</b>', '</a>'].join('\n')
    )
  })

  it('keeps the output well-formed when not decoding', () => {
    const source = '<a note="say &quot;hi&quot; &amp; go"><b>Fish &amp; Chips &lt;3</b></a>'
    const printed = prettyPrintXml(source, { decodeEntities: false })
    expect(printed).toBe(
      ['<a note="say &quot;hi&quot; &amp; go">', '  <b>Fish &amp; Chips &lt;3</b>', '</a>'].join(
        '\n'
      )
    )
    expect(parseXmlDocument(printed ?? '')).not.toBeNull()
  })

  it('keeps the XML declaration, comments and empty elements', () => {
    const source = '<?xml version="1.0" encoding="utf-8"?>\n<a><!-- note --><b/><c></c></a>'
    expect(prettyPrintXml(source, { decodeEntities: false })).toBe(
      [
        '<?xml version="1.0" encoding="utf-8"?>',
        '<a>',
        '  <!-- note -->',
        '  <b/>',
        '  <c/>',
        '</a>'
      ].join('\n')
    )
  })

  it('reflows already indented XML', () => {
    const source = '<a>\n      <b>1</b>\n\n   <b>2</b>\n</a>'
    expect(prettyPrintXml(source, { decodeEntities: false })).toBe(
      ['<a>', '  <b>1</b>', '  <b>2</b>', '</a>'].join('\n')
    )
  })

  it('puts mixed content text on its own lines', () => {
    expect(prettyPrintXml('<p>Hello <b>there</b> friend</p>', { decodeEntities: false })).toBe(
      ['<p>', '  Hello', '  <b>there</b>', '  friend', '</p>'].join('\n')
    )
  })

  it('returns null for malformed XML', () => {
    expect(prettyPrintXml('<a><b></a>', { decodeEntities: true })).toBeNull()
  })
})
