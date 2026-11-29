import { afterEach, describe, expect, it, vi } from 'vitest'
import { createEmptySiteEnvironment, type Site } from '../../shared/site-types'
import type { SiteRunConfig } from './pipeline-contract'
import { setSiteTelemetrySink } from './site-run-telemetry'
import { createSiteSshSession } from './site-ssh-session'

const { connect } = vi.hoisted(() => ({ connect: vi.fn() }))
vi.mock('../ssh/ssh-connection', () => ({
  SshConnection: class {
    connect = connect
    disconnect = vi.fn(async () => {})
    useStoredPassword = vi.fn()
  }
}))

function config(): SiteRunConfig {
  const environment = {
    ...createEmptySiteEnvironment(),
    hostname: 'web.example.com',
    username: 'deploy'
  }
  const site = { id: 'site-1', environments: { main: environment } } as unknown as Site
  return {
    site,
    environmentName: 'main',
    environment,
    group: 'import',
    wpDir: '/srv/site',
    sshPassword: '',
    dbPassword: ''
  }
}

afterEach(() => setSiteTelemetrySink(null))

describe('site_ssh_connect_failed', () => {
  it('reports a refused connection from the raw error, before it is wrapped', async () => {
    const sink = vi.fn()
    setSiteTelemetrySink(sink)
    connect.mockRejectedValueOnce(
      Object.assign(new Error('connect ECONNREFUSED 10.0.0.1:22'), { code: 'ECONNREFUSED' })
    )
    await expect(createSiteSshSession(config(), new AbortController().signal)).rejects.toThrow(
      'Could not connect'
    )
    expect(sink.mock.calls).toEqual([
      ['site_ssh_connect_failed', { failure_class: 'network', stage: 'connect' }]
    ])
  })

  it('stays quiet when the run was cancelled mid-connect', async () => {
    const sink = vi.fn()
    setSiteTelemetrySink(sink)
    const controller = new AbortController()
    connect.mockImplementationOnce(async () => {
      controller.abort()
      throw new Error('socket closed')
    })
    await expect(createSiteSshSession(config(), controller.signal)).rejects.toThrow()
    expect(sink).not.toHaveBeenCalled()
  })
})
