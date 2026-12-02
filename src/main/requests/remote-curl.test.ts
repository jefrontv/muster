import { describe, expect, it } from 'vitest'
import { buildRequestMessage } from '../../shared/request-message'
import { splitShellWords } from '../../shared/request-shell-words'
import { buildRemoteCurlCommand, createOutputCapture, parseRemoteCurlOutput } from './remote-curl'

const MARKER = '__M__'

function capture(text: string, headLimit = 1 << 20, tailLimit = 64) {
  const out = createOutputCapture(headLimit, tailLimit)
  for (let i = 0; i < text.length; i += 7) {
    out.push(Buffer.from(text.slice(i, i + 7), 'latin1'))
  }
  return out.result()
}

describe('buildRemoteCurlCommand', () => {
  it('quotes every argument so the remote shell sees them literally', () => {
    const message = buildRequestMessage({
      method: 'POST',
      url: "http://localhost:3000/a?x=$(id)'",
      headers: [
        { name: 'X-Empty', value: '', enabled: true },
        { name: 'X-Q', value: "it's", enabled: true }
      ],
      queryParams: [],
      body: { kind: 'raw', contentType: 'text/plain', text: '@/etc/passwd' }
    })
    const command = buildRemoteCurlCommand(message, { timeoutMs: 1500, marker: MARKER })
    const words = splitShellWords(command)
    expect(words.slice(0, 8)).toEqual([
      'curl',
      '-sS',
      '-i',
      '-L',
      '--max-redirs',
      '10',
      '--max-time',
      '2'
    ])
    expect(words).toContain('X-Empty;')
    expect(words).toContain("X-Q: it's")
    expect(words[words.indexOf('--data-raw') + 1]).toBe('@/etc/passwd')
    expect(words.at(-1)).toBe("http://localhost:3000/a?x=$(id)'")
    expect(words[words.indexOf('-w') + 1]).toBe(
      '\n__M__ %{http_code} %{time_total} %{size_download}'
    )
  })

  it('uses -I for HEAD', () => {
    const message = buildRequestMessage({
      method: 'HEAD',
      url: 'http://a',
      headers: [],
      queryParams: [],
      body: { kind: 'none' }
    })
    expect(
      splitShellWords(buildRemoteCurlCommand(message, { timeoutMs: 1, marker: MARKER }))
    ).toContain('-I')
  })
})

describe('parseRemoteCurlOutput', () => {
  it('reads the final response after redirects and 100 Continue', () => {
    const output =
      'HTTP/1.1 100 Continue\r\n\r\n' +
      'HTTP/1.1 301 Moved Permanently\r\nLocation: /b\r\n\r\n' +
      'HTTP/2 200 \r\ncontent-type: application/json\r\nx-a: 1\r\n\r\n' +
      '{"ok":true}' +
      '\n__M__ 200 0.250 11'
    const parsed = parseRemoteCurlOutput(capture(output), MARKER, 1000)
    expect(parsed).toMatchObject({
      status: 200,
      statusText: '',
      headers: [
        { name: 'content-type', value: 'application/json', enabled: true },
        { name: 'x-a', value: '1', enabled: true }
      ],
      truncated: false,
      sizeBytes: 11,
      durationMs: 250
    })
    expect(parsed?.body.toString()).toBe('{"ok":true}')
  })

  it('caps the body and still finds the summary in the tail', () => {
    const body = 'x'.repeat(500)
    const output = `HTTP/1.1 200 OK\r\n\r\n${body}\n__M__ 200 1.5 500`
    const parsed = parseRemoteCurlOutput(capture(output, 100), MARKER, 50)
    expect(parsed?.status).toBe(200)
    expect(parsed?.statusText).toBe('OK')
    expect(parsed?.body.byteLength).toBe(50)
    expect(parsed?.truncated).toBe(true)
    expect(parsed?.sizeBytes).toBe(500)
  })

  it('returns null when curl never got a response', () => {
    expect(parseRemoteCurlOutput(capture('\n__M__ 000 0.01 0'), MARKER, 10)).toBeNull()
    expect(parseRemoteCurlOutput(capture('garbage'), MARKER, 10)).toBeNull()
  })
})
