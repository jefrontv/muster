import { describe, expect, it } from 'vitest'
import { requestDraftToHttpFile } from './project-tool-http-file'
import { parseHttpFile, planHttpImport } from './request-http-import'

const SAMPLE = `@host = https://goud.api.red61.co.uk
@apiKey =

### Events: all events
POST {{host}}/soap
Content-Type: text/xml; charset=utf-8
SOAPAction: getEvents

<soap:Envelope><soap:Body><apiGetEvents/></soap:Body></soap:Envelope>

###
# @name Venues: list
GET {{host}}/venues
  ?limit=10
  &page=2
Accept: application/json

### Create
POST https://x.test/items
Content-Type: application/json

{"name": "Ada"}

### Not a request
just some notes
`

describe('parseHttpFile', () => {
  it('reads named requests, file variables, queries and bodies', () => {
    const parsed = parseHttpFile(SAMPLE)
    expect(parsed.variables).toEqual({ host: 'https://goud.api.red61.co.uk', apiKey: '' })
    expect(parsed.skipped).toBe(1)
    const [soap, venues, create] = parsed.requests
    expect(soap.name).toBe('Events: all events')
    expect(soap.body).toEqual({
      kind: 'raw',
      contentType: 'text/xml; charset=utf-8',
      text: '<soap:Envelope><soap:Body><apiGetEvents/></soap:Body></soap:Envelope>'
    })
    expect(soap.headers.map((h) => h.name)).toEqual(['Content-Type', 'SOAPAction'])
    expect(venues.name).toBe('Venues: list')
    expect(venues.url).toBe('{{host}}/venues')
    expect(venues.queryParams.map((p) => [p.name, p.value])).toEqual([
      ['limit', '10'],
      ['page', '2']
    ])
    expect(create.body).toEqual({ kind: 'json', text: '{"name": "Ada"}' })
    expect(create.headers).toEqual([])
  })

  it('round-trips what Muster exports', () => {
    const text = requestDraftToHttpFile({
      name: 'Ping',
      method: 'PUT',
      url: 'https://x.test/a',
      headers: [{ name: 'X-Key', value: '{{key}}', enabled: true }],
      queryParams: [{ name: 'q', value: '1', enabled: true }],
      body: { kind: 'json', text: '{"a":1}' }
    })
    const [request] = parseHttpFile(text).requests
    expect(request).toMatchObject({ name: 'Ping', method: 'PUT', url: 'https://x.test/a' })
    expect(request.headers).toEqual([{ name: 'X-Key', value: '{{key}}', enabled: true }])
    expect(request.body).toEqual({ kind: 'json', text: '{"a":1}' })
  })
})

describe('planHttpImport', () => {
  it('updates same-named requests in the folder and appends the rest', () => {
    const [soap, venues] = parseHttpFile(SAMPLE).requests
    const plan = planHttpImport(
      [soap, venues],
      [
        {
          id: 'r1',
          projectId: 'p',
          folder: 'Red61',
          order: 4,
          createdAt: 1,
          updatedAt: 1,
          ...soap,
          method: 'GET'
        }
      ],
      { projectId: 'p', folder: 'Red61', now: 9 }
    )
    expect(plan[0]).toMatchObject({
      id: 'r1',
      method: 'POST',
      order: 4,
      createdAt: 1,
      folder: 'Red61'
    })
    expect(plan[1]).toMatchObject({ name: 'Venues: list', order: 6, folder: 'Red61' })
    expect(plan[1].id).toBeUndefined()
  })
})
