import { describe, expect, it } from 'vitest'
import { isLocalDevHost } from './local-dev-host'

describe('isLocalDevHost', () => {
  it('accepts loopback and local dev domains', () => {
    for (const host of [
      'localhost',
      '127.0.0.1',
      '[::1]',
      'aidc.local',
      'shop.test',
      'x.ddev.site',
      'app.localhost'
    ]) {
      expect(isLocalDevHost(host)).toBe(true)
    }
  })

  it('rejects public hosts, including look-alikes', () => {
    for (const host of ['example.com', 'local.example.com', 'testing.com', '10.0.0.5', 'mylocal']) {
      expect(isLocalDevHost(host)).toBe(false)
    }
  })
})
