import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'
import { createEmptySiteEnvironment, type Site } from '../../shared/site-types'
import type { SiteRunConfig } from './pipeline-contract'
import { setSiteTelemetrySink } from './site-run-telemetry'
import { createSiteEnvironmentLockStore } from './site-environment-lock-store'
import { createSiteSshSession } from './site-ssh-session'

const lockDir = mkdtempSync(path.join(tmpdir(), 'ssh-telemetry-locks-'))
const locks = createSiteEnvironmentLockStore({
  filePath: path.join(lockDir, 'locks.json'),
  readSshSecretBytes: () => null
})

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

afterEach(() => {
  setSiteTelemetrySink(null)
  locks.unlock('site-1', 'main')
})
afterAll(() => rmSync(lockDir, { recursive: true, force: true }))

describe('site_ssh_connect_failed', () => {
  it('reports a refused connection from the raw error, before it is wrapped', async () => {
    const sink = vi.fn()
    setSiteTelemetrySink(sink)
    connect.mockRejectedValueOnce(
      Object.assign(new Error('connect ECONNREFUSED 10.0.0.1:22'), { code: 'ECONNREFUSED' })
    )
    await expect(
      createSiteSshSession(config(), new AbortController().signal, locks)
    ).rejects.toThrow('is locked')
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
    await expect(createSiteSshSession(config(), controller.signal, locks)).rejects.toThrow()
    expect(sink).not.toHaveBeenCalled()
  })
})
