import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { describe, expect, it } from 'vitest'
import { ActiveCollabApiError, createAcHttp } from './http'
import { acRequestNeverSent } from './request-never-sent'

const fetchFailed = (cause: unknown) => new TypeError('fetch failed', { cause })
const fault = (code: string, syscall?: string) => Object.assign(new Error(code), { code, syscall })

describe('acRequestNeverSent', () => {
  it.each([
    ['refused', fetchFailed(fault('ECONNREFUSED', 'connect'))],
    ['no DNS', fetchFailed(fault('ENOTFOUND', 'getaddrinfo'))],
    ['connect timeout', fetchFailed(fault('UND_ERR_CONNECT_TIMEOUT'))],
    [
      'every address refused',
      fetchFailed(
        new AggregateError(
          [fault('ECONNREFUSED', 'connect'), fault('ENETUNREACH', 'connect')],
          'all refused'
        )
      )
    ]
  ])('is true when the connection was never made: %s', (_name, error) => {
    expect(acRequestNeverSent(error)).toBe(true)
  })

  it.each([
    ['our timeout', new DOMException('timed out', 'TimeoutError')],
    ['dropped mid-request', fetchFailed(fault('ECONNRESET', 'read'))],
    ['closed by the server', fetchFailed(fault('UND_ERR_SOCKET'))],
    ['unreachable after connecting', fetchFailed(fault('EHOSTUNREACH', 'read'))],
    ['no cause', new TypeError('fetch failed')],
    ['empty aggregate', fetchFailed(new AggregateError([], 'none'))]
  ])('is false when the instance may have acted: %s', (_name, error) => {
    expect(acRequestNeverSent(error)).toBe(false)
  })

  it('recognises a refused connection from the real fetch', async () => {
    const server = createServer()
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const { port } = server.address() as AddressInfo
    await new Promise((resolve) => server.close(resolve))
    const http = createAcHttp({ baseUrl: `http://127.0.0.1:${port}`, token: null })
    const error = await http.request('x', { method: 'POST' }).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ActiveCollabApiError)
    expect(error).toMatchObject({ status: 0, neverSent: true })
  })

  it('does not claim that for a real server that takes the request and hangs up', async () => {
    const server = createServer((req) => req.socket.destroy())
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const { port } = server.address() as AddressInfo
    const http = createAcHttp({ baseUrl: `http://127.0.0.1:${port}`, token: null })
    const error = await http.request('x', { method: 'POST' }).catch((e: unknown) => e)
    await new Promise((resolve) => server.close(resolve))
    expect(error).toMatchObject({ status: 0, neverSent: false })
  })
})
