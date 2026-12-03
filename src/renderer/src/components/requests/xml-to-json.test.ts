// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { xmlToJson } from './xml-to-json'

const SOAP_SAMPLE =
  '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body><ns2:apiGetEventsResponse xmlns:ns2="http://api.via.red61.com/"><value><id>7152:4539</id><title>22nd Theatresports</title><eventTags><id>7152:3</id><title>Family Friendly</title></eventTags></value><value><id>7152:4540</id><title>Other</title></value></ns2:apiGetEventsResponse></soap:Body></soap:Envelope>'

describe('xmlToJson', () => {
  it('converts a SOAP response, dropping prefixes and grouping repeated siblings', () => {
    expect(xmlToJson(SOAP_SAMPLE)).toEqual({
      Envelope: {
        Body: {
          apiGetEventsResponse: {
            value: [
              {
                id: '7152:4539',
                title: '22nd Theatresports',
                eventTags: { id: '7152:3', title: 'Family Friendly' }
              },
              { id: '7152:4540', title: 'Other' }
            ]
          }
        }
      }
    })
  })

  it('keeps attributes as @ keys without xmlns declarations', () => {
    expect(
      xmlToJson(
        '<r xmlns="urn:x" xmlns:a="urn:a"><item a:code="7" lang="en">Tea &amp; cake</item></r>'
      )
    ).toEqual({ r: { item: { '@code': '7', '@lang': 'en', '#text': 'Tea & cake' } } })
  })

  it('puts mixed content text under #text', () => {
    expect(xmlToJson('<p>Hello <b>there</b> friend</p>')).toEqual({
      p: { b: 'there', '#text': 'Hello friend' }
    })
  })

  it('turns empty elements into empty strings and attribute-only elements into objects', () => {
    expect(xmlToJson('<r><empty/><flag on="yes"/></r>')).toEqual({
      r: { empty: '', flag: { '@on': 'yes' } }
    })
  })

  it('makes an array from three or more repeated siblings in order', () => {
    expect(xmlToJson('<r><n>1</n><n>2</n><n>3</n></r>')).toEqual({ r: { n: ['1', '2', '3'] } })
  })

  it('stores a __proto__ element as a plain key', () => {
    const json = xmlToJson('<r><__proto__>x</__proto__></r>') as { r: Record<string, unknown> }
    expect(Object.keys(json.r)).toEqual(['__proto__'])
    expect(Object.getPrototypeOf(json.r)).toBe(Object.prototype)
  })

  it('returns null for malformed XML', () => {
    expect(xmlToJson('<a><b></a>')).toBeNull()
  })
})
