import { describe, expect, it } from 'vitest'
import { applyCapturedValues, evaluateCaptures, readXmlPath } from './request-captures'

const SOAP = `<?xml version="1.0"?><soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body><ns2:apiGetEventsResponse xmlns:ns2="http://api.via.red61.com/"><value><id>7152:4539</id><title>Clash &amp;amp; Titans</title><eventTags><id>7152:3</id></eventTags><empty/></value><value><id>7152:4540</id></value></ns2:apiGetEventsResponse></soap:Body></soap:Envelope>`

describe('request captures', () => {
  it('reads the first matching XML element, ignoring prefixes', () => {
    expect(readXmlPath(SOAP, 'value/id')).toBe('7152:4539')
    expect(readXmlPath(SOAP, 'eventTags/id')).toBe('7152:3')
    expect(readXmlPath(SOAP, 'soap:Body/apiGetEventsResponse/value/title')).toBe(
      'Clash &amp; Titans'
    )
    expect(readXmlPath(SOAP, 'value/empty')).toBe('')
    expect(readXmlPath(SOAP, 'missing')).toBeUndefined()
  })

  it('evaluates every source and reports misses', () => {
    const outcomes = evaluateCaptures(
      [
        { variable: 'eventId', source: 'xml', path: 'value/id', enabled: true },
        { variable: 'token', source: 'header', path: 'x-token', enabled: true },
        { variable: 'skip', source: 'json', path: 'a', enabled: false },
        { variable: 'num', source: 'regex', path: '(\\d+):4540', enabled: true },
        { variable: 'nope', source: 'json', path: 'a.b', enabled: true }
      ],
      { headers: [{ name: 'X-Token', value: 'abc', enabled: true }], text: SOAP }
    )
    expect(outcomes).toEqual([
      { variable: 'eventId', value: '7152:4539' },
      { variable: 'token', value: 'abc' },
      { variable: 'num', value: '7152' },
      { variable: 'nope', error: expect.any(String) }
    ])
  })

  it('reads JSON paths and writes only changed values', () => {
    const outcomes = evaluateCaptures(
      [{ variable: 'id', source: 'json', path: 'data.items[1].id', enabled: true }],
      { headers: [], text: '{"data":{"items":[{"id":1},{"id":2}]}}' }
    )
    expect(outcomes).toEqual([{ variable: 'id', value: '2' }])
    expect(applyCapturedValues({ id: '2' }, outcomes)).toBeNull()
    expect(applyCapturedValues({ other: 'x' }, outcomes)).toEqual({ other: 'x', id: '2' })
  })
})
