import { describe, expect, it } from 'vitest'
import { httpFileName, requestsToHttpFile } from './request-http-file'
import { buildRequestMessage } from './request-message'

describe('requestsToHttpFile', () => {
  it('writes file variables, keeps placeholders and blanks secret-looking values', () => {
    const message = buildRequestMessage({
      method: 'POST',
      url: '{{baseUrl}}/users',
      headers: [{ name: 'Authorization', value: 'Bearer {{apiToken}}', enabled: true }],
      queryParams: [],
      body: { kind: 'json', text: '{\r\n  "a": 1\r\n}' }
    })
    const text = requestsToHttpFile(
      [{ name: 'Create\nuser', message }],
      [
        ['baseUrl', 'https://api.test'],
        ['apiToken', 'secret-value']
      ]
    )
    expect(text).toBe(
      [
        '@baseUrl = https://api.test',
        '@apiToken =',
        '',
        '### Create user',
        'POST {{baseUrl}}/users HTTP/1.1',
        'Authorization: Bearer {{apiToken}}',
        'Content-Type: application/json',
        '',
        '{\n  "a": 1\n}',
        ''
      ].join('\n')
    )
  })

  it('separates several requests and omits empty bodies', () => {
    const get = buildRequestMessage({
      method: 'GET',
      url: 'https://a.test',
      headers: [],
      queryParams: [],
      body: { kind: 'none' }
    })
    expect(
      requestsToHttpFile([
        { name: 'One', message: get },
        { name: 'Two', message: get }
      ])
    ).toBe('### One\nGET https://a.test HTTP/1.1\n\n### Two\nGET https://a.test HTTP/1.1\n')
  })
})

describe('httpFileName', () => {
  it('slugs the name', () => {
    expect(httpFileName('Get users / page 2')).toBe('get-users-page-2.http')
    expect(httpFileName('!!!')).toBe('request.http')
  })
})
