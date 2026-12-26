import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createEmptySiteEnvironment, type Site } from '../../shared/site-types'
import { SiteEnvironmentLockedError, type SiteRunConfig } from './pipeline-contract'
import {
  createSiteEnvironmentLockStore,
  type SiteEnvironmentLockStore
} from './site-environment-lock-store'
import { createSiteSshSession } from './site-ssh-session'

const { connect, constructed } = vi.hoisted(() => ({ connect: vi.fn(), constructed: vi.fn() }))
vi.mock('../ssh/ssh-connection', () => ({
  SshConnection: class {
    constructor() {
      constructed()
    }
    connect = connect
    disconnect = vi.fn(async () => {})
    useStoredPassword = vi.fn()
  }
}))

let dir: string
let locks: SiteEnvironmentLockStore

function config(): SiteRunConfig {
  const environment = {
    ...createEmptySiteEnvironment(),
    hostname: 'web.example.com',
    username: 'deploy'
  }
  const site = { id: 'site-1', environments: { production: environment } } as unknown as Site
  return {
    site,
    environmentName: 'production',
    environment,
    group: 'deploy',
    wpDir: '/srv/site',
    sshPassword: 'hunter2',
    dbPassword: '',
    source: 'agent:run_ssh_command'
  }
}

const open = () => createSiteSshSession(config(), new AbortController().signal, locks)

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'ssh-locks-'))
  locks = createSiteEnvironmentLockStore({
    filePath: path.join(dir, 'locks.json'),
    readSshSecretBytes: () => Buffer.from('cipher')
  })
  connect.mockReset()
  constructed.mockReset()
})

afterEach(() => rmSync(dir, { recursive: true, force: true }))

describe('createSiteSshSession lock gate', () => {
  it('locks on the first rejected login and never tries again', async () => {
    connect.mockRejectedValueOnce(
      Object.assign(new Error('All configured authentication methods failed hunter2'), {
        level: 'client-authentication'
      })
    )
    const first = await open().catch((error: unknown) => error)
    expect(first).toBeInstanceOf(SiteEnvironmentLockedError)
    const lock = (first as SiteEnvironmentLockedError).lock
    expect(lock).toMatchObject({ reason: 'auth-rejected', source: 'agent:run_ssh_command' })
    expect(lock.detail).not.toContain('hunter2')

    // The retry an agent would make: refused before any connection object exists.
    constructed.mockClear()
    await expect(open()).rejects.toBeInstanceOf(SiteEnvironmentLockedError)
    await expect(open()).rejects.toBeInstanceOf(SiteEnvironmentLockedError)
    expect(constructed).not.toHaveBeenCalled()
    expect(connect).toHaveBeenCalledTimes(1)
  })

  it('locks on the first unreachable connect and never tries again', async () => {
    connect.mockRejectedValueOnce(
      Object.assign(new Error('connect ECONNREFUSED 10.0.0.1:22'), { code: 'ECONNREFUSED' })
    )
    const error = await open().catch((err: unknown) => err)
    expect((error as SiteEnvironmentLockedError).lock.reason).toBe('unreachable')
    constructed.mockClear()
    await expect(open()).rejects.toBeInstanceOf(SiteEnvironmentLockedError)
    expect(constructed).not.toHaveBeenCalled()
  })

  it('does not lock on a failure that says nothing about the server', async () => {
    connect.mockRejectedValue(
      Object.assign(new Error('getaddrinfo ENOTFOUND web.example.com'), { code: 'ENOTFOUND' })
    )
    for (let i = 0; i < 3; i++) {
      await expect(open()).rejects.not.toBeInstanceOf(SiteEnvironmentLockedError)
    }
    expect(locks.listLocks()).toEqual([])
  })

  it('connects again after a manual unlock', async () => {
    connect.mockRejectedValueOnce(new Error('All configured authentication methods failed'))
    await expect(open()).rejects.toBeInstanceOf(SiteEnvironmentLockedError)
    locks.unlock('site-1', 'production')
    connect.mockResolvedValueOnce(undefined)
    const session = await open()
    expect(connect).toHaveBeenCalledTimes(2)
    await session.close()
  })
})

describe('createSiteSshSession with an unreadable password', () => {
  const openWith = (sshUseAgent: boolean) => {
    const base = config()
    return createSiteSshSession(
      {
        ...base,
        environment: { ...base.environment, sshUseAgent },
        sshPassword: '',
        sshPasswordUnreadable: true
      },
      new AbortController().signal,
      locks
    )
  }

  it('refuses before any connection and records no lock', async () => {
    await expect(openWith(false)).rejects.toThrow(/could not decrypt the SSH password/)
    expect(constructed).not.toHaveBeenCalled()
    expect(locks.getLiveLock('site-1', 'production', config().environment)).toBeNull()
  })

  it('still connects when the environment signs in with the SSH agent', async () => {
    connect.mockResolvedValueOnce(undefined)
    await openWith(true)
    expect(connect).toHaveBeenCalledTimes(1)
  })
})
