import { describe, expect, it } from 'vitest'
import { parseCurlCommand, requestToCurl } from './request-curl'
import { buildRequestMessage } from './request-message'
import { splitShellWords } from './request-shell-words'

describe('splitShellWords', () => {
  it('handles quotes, escapes, $-strings and continuations', () => {
    expect(
      splitShellWords("curl 'a b' \"c \\\"d\\\"\" e\\ f \\\n  $'g\\nh\\x41' 'it'\\''s'")
    ).toEqual(['curl', 'a b', 'c "d"', 'e f', 'g\nhA', "it's"])
  })
})

describe('requestToCurl', () => {
  it('quotes every part and round-trips through the parser', () => {
    const message = buildRequestMessage({
      method: 'POST',
      url: 'https://a.test/x',
      headers: [{ name: 'X-Quote', value: "it's", enabled: true }],
      queryParams: [{ name: 'q', value: '1', enabled: true }],
      body: { kind: 'json', text: '{"a":"b\'c"}' }
    })
    const curl = requestToCurl(message)
    expect(curl).toContain("-H 'X-Quote: it'\\''s'")
    const parsed = parseCurlCommand(curl)
    expect(parsed).toEqual({
      method: 'POST',
      url: 'https://a.test/x',
      headers: [{ name: 'X-Quote', value: "it's", enabled: true }],
      queryParams: [{ name: 'q', value: '1', enabled: true }],
      body: { kind: 'json', text: '{"a":"b\'c"}' }
    })
  })

  it('uses --head for HEAD and no -X for a plain GET', () => {
    const head = buildRequestMessage({
      method: 'HEAD',
      url: 'https://a.test',
      headers: [],
      queryParams: [],
      body: { kind: 'none' }
    })
    expect(requestToCurl(head)).toBe("curl \\\n  --head \\\n  'https://a.test'")
    expect(requestToCurl({ ...head, method: 'GET' })).toBe("curl \\\n  'https://a.test'")
  })
})

describe('parseCurlCommand', () => {
  it('reads a Chrome "Copy as cURL" command', () => {
    const parsed = parseCurlCommand(
      "curl 'https://a.test/api?x=1' \\\n  -H 'accept: */*' \\\n  -H 'content-type: application/json' \\\n  --data-raw $'{\"n\":\"\\xe9\"}' \\\n  --compressed"
    )
    expect(parsed?.method).toBe('POST')
    expect(parsed?.url).toBe('https://a.test/api')
    expect(parsed?.queryParams).toEqual([{ name: 'x', value: '1', enabled: true }])
    expect(parsed?.headers).toEqual([{ name: 'accept', value: '*/*', enabled: true }])
    expect(parsed?.body).toEqual({ kind: 'json', text: '{"n":"\xe9"}' })
  })

  it('turns url-encoded data into form fields and -u into basic auth', () => {
    const parsed = parseCurlCommand('curl -u user:pass -d "a=1&b=two+words" example.test/login')
    expect(parsed?.url).toBe('http://example.test/login')
    expect(parsed?.headers).toEqual([
      { name: 'Authorization', value: 'Basic dXNlcjpwYXNz', enabled: true }
    ])
    expect(parsed?.body).toEqual({
      kind: 'form',
      fields: [
        { name: 'a', value: '1', enabled: true },
        { name: 'b', value: 'two words', enabled: true }
      ]
    })
  })

  it('keeps other bodies raw with their content type', () => {
    const parsed = parseCurlCommand(
      "curl -XPUT -H'Content-Type: text/xml' --data-binary '<a/>' https://a.test"
    )
    expect(parsed?.method).toBe('PUT')
    expect(parsed?.headers).toEqual([])
    expect(parsed?.body).toEqual({ kind: 'raw', contentType: 'text/xml', text: '<a/>' })
  })

  it('moves data into the query with -G and honours -I', () => {
    expect(parseCurlCommand('curl -G -d q=1 https://a.test')?.queryParams).toEqual([
      { name: 'q', value: '1', enabled: true }
    ])
    expect(parseCurlCommand('curl -I https://a.test')?.method).toBe('HEAD')
  })

  it('skips option values and file uploads, and rejects non-curl text', () => {
    const parsed = parseCurlCommand(
      'curl -o out.txt -m 5 -F name=x -F file=@a.png https://a.test/up'
    )
    expect(parsed?.url).toBe('https://a.test/up')
    expect(parsed?.body).toEqual({
      kind: 'form',
      fields: [{ name: 'name', value: 'x', enabled: true }]
    })
    expect(parseCurlCommand('wget https://a.test')).toBeNull()
    expect(parseCurlCommand('curl -s')).toBeNull()
  })
})
