import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ net: { fetch: vi.fn() } }))

import { requestTelemetryDeletion } from './delete-my-data'

describe('requestTelemetryDeletion', () => {
  afterEach(() => {
    delete process.env.MUSTER_TELEMETRY_URL
    delete process.env.MUSTER_TELEMETRY_KEY
  })

  it('posts the install ID with the key header to the delete endpoint', async () => {
    process.env.MUSTER_TELEMETRY_URL = 'http://127.0.0.1:8099/'
    process.env.MUSTER_TELEMETRY_KEY = 'local-key'
    const fetchMock = vi.fn(async () => ({ status: 200 }))
    await expect(requestTelemetryDeletion('install-1', fetchMock)).resolves.toEqual({ ok: true })
    expect(fetchMock).toHaveBeenCalledWith(
      'http://127.0.0.1:8099/telemetry/delete',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ install_id: 'install-1' }),
        headers: expect.objectContaining({ 'X-Muster-Telemetry-Key': 'local-key' })
      })
    )
  })

  it('reports only the status on failure', async () => {
    await expect(
      requestTelemetryDeletion('install-1', async () => ({ status: 429 }))
    ).resolves.toEqual({ ok: false, error: 'HTTP 429' })
    await expect(
      requestTelemetryDeletion('install-1', async () => {
        throw new Error('getaddrinfo ENOTFOUND muster.tools.efront.dev')
      })
    ).resolves.toEqual({ ok: false, error: 'network request failed' })
  })
})
