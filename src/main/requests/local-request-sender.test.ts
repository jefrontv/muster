import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { describeFetchError, sendLocalRequest, validateRequestUrl } from './local-request-sender'
import { createBodyAccumulator, isBinaryContentType } from './request-response-body'

let server: Server
let origin = ''

beforeAll(async () => {
  server = createServer((req, res) => {
    if (req.url === '/redirect') {
      res.writeHead(302, { location: '/echo' })
      res.end()
      return
    }
    if (req.url === '/big') {
      res.writeHead(200, { 'content-type': 'text/plain' })
      res.end('a'.repeat(1000))
      return
    }
    let body = ''
    req.on('data', (chunk) => (body += chunk))
    req.on('end', () => {
      res.writeHead(201, { 'content-type': 'application/json; charset=utf-8', 'x-test': 'yes' })
      res.end(JSON.stringify({ method: req.method, type: req.headers['content-type'], body }))
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

afterAll(() => {
  server.close()
})

describe('sendLocalRequest', () => {
  it('sends the body and reports status, headers and size', async () => {
    const result = await sendLocalRequest(
      {
        method: 'POST',
        url: `${origin}/echo`,
        headers: [['Content-Type', 'text/plain']],
        body: 'hé'
      },
      { fetchImpl: fetch, signal: new AbortController().signal }
    )
    expect(result.status).toBe(201)
    expect(result.headers).toContainEqual({ name: 'x-test', value: 'yes', enabled: true })
    expect(JSON.parse(result.body.text)).toEqual({ method: 'POST', type: 'text/plain', body: 'hé' })
    expect(result.sizeBytes).toBe(Buffer.byteLength(result.body.text))
    expect(result.error).toBeUndefined()
  })

  it('follows redirects and caps the displayed body', async () => {
    const redirected = await sendLocalRequest(
      { method: 'GET', url: `${origin}/redirect`, headers: [], body: null },
      { fetchImpl: fetch, signal: new AbortController().signal }
    )
    expect(redirected.status).toBe(201)
    const big = await sendLocalRequest(
      { method: 'GET', url: `${origin}/big`, headers: [], body: null },
      { fetchImpl: fetch, signal: new AbortController().signal, bodyLimit: 10 }
    )
    expect(big.body).toEqual({ text: 'aaaaaaaaaa', truncated: true })
    expect(big.sizeBytes).toBe(1000)
  })

  it('rejects URLs it cannot send without touching the network', async () => {
    const result = await sendLocalRequest(
      { method: 'GET', url: 'file:///etc/passwd', headers: [], body: null },
      { fetchImpl: fetch, signal: new AbortController().signal }
    )
    expect(result.error).toBe('Only http and https URLs can be sent.')
    expect(validateRequestUrl('')).toBe('Enter a URL.')
    expect(validateRequestUrl('nope')).toBe('Not a valid URL: nope')
  })
})

describe('response body helpers', () => {
  it('describes undici errors by their cause', () => {
    const cause = Object.assign(new Error('getaddrinfo failed'), { code: 'ENOTFOUND' })
    expect(describeFetchError(new TypeError('fetch failed', { cause }))).toBe(
      'ENOTFOUND: getaddrinfo failed'
    )
    expect(describeFetchError('x')).toBe('x')
  })

  it('treats images and archives as binary but not svg or json', () => {
    expect(isBinaryContentType('image/png')).toBe(true)
    expect(isBinaryContentType('application/zip')).toBe(true)
    expect(isBinaryContentType('image/svg+xml')).toBe(false)
    expect(isBinaryContentType('application/json')).toBe(false)
  })

  it('keeps the first bytes and counts the rest', () => {
    const acc = createBodyAccumulator(3)
    acc.push(new Uint8Array([1, 2]))
    acc.push(new Uint8Array([3, 4, 5]))
    expect(Array.from(acc.bytes())).toEqual([1, 2, 3])
    expect(acc.total).toBe(5)
    expect(acc.truncated).toBe(true)
  })
})
