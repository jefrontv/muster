import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  createEmptySiteEnvironment,
  type Site,
  type SiteEnvironment
} from '../../shared/site-types'
import {
  createSiteEnvironmentLockStore,
  type SiteEnvironmentLockStore
} from './site-environment-lock-store'

let dir: string
let clock: number
let secret: Buffer | null
let store: SiteEnvironmentLockStore

const environment = (patch: Partial<SiteEnvironment> = {}): SiteEnvironment => ({
  ...createEmptySiteEnvironment(),
  hostname: 'web.example.com',
  username: 'deploy',
  ...patch
})

const attempt = (env: SiteEnvironment = environment()) => ({
  siteId: 'site-1',
  environmentName: 'production',
  environment: env,
  detail: 'All configured authentication methods failed',
  source: 'agent:run_ssh_command'
})

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'site-locks-'))
  clock = 1_000_000
  secret = Buffer.from('ciphertext-v1')
  store = createSiteEnvironmentLockStore({
    filePath: path.join(dir, 'locks.json'),
    readSshSecretBytes: () => secret,
    now: () => clock
  })
})

afterEach(() => rmSync(dir, { recursive: true, force: true }))

describe('site environment lock store', () => {
  it('locks on a rejected login and reports the attempt', () => {
    const lock = store.recordAuthRejected(attempt())
    expect(lock).toMatchObject({
      reason: 'auth-rejected',
      target: 'deploy@web.example.com:22',
      source: 'agent:run_ssh_command'
    })
    expect(store.getLiveLock('site-1', 'production', environment())).toEqual(lock)
  })

  it('lifts an auth lock once the password changes', () => {
    store.recordAuthRejected(attempt())
    secret = Buffer.from('ciphertext-v2')
    expect(store.getLiveLock('site-1', 'production', environment())).toBeNull()
    // Removed from disk, not just hidden: restoring the old secret does not bring it back.
    secret = Buffer.from('ciphertext-v1')
    expect(store.getLiveLock('site-1', 'production', environment())).toBeNull()
  })

  it.each([
    ['hostname', { hostname: 'web2.example.com' }],
    ['username', { username: 'admin' }],
    ['port', { sshPort: '2222' }],
    ['key option', { sshUseAgent: true }]
  ])('lifts an auth lock once the %s changes', (_label, patch) => {
    store.recordAuthRejected(attempt())
    expect(store.getLiveLock('site-1', 'production', environment(patch))).toBeNull()
  })

  it('keeps the lock when an unrelated field changes', () => {
    store.recordAuthRejected(attempt())
    expect(
      store.getLiveLock(
        'site-1',
        'production',
        environment({ rootPath: 'www', deployThemes: true })
      )
    ).not.toBeNull()
  })

  it('locks on the first unreachable connect', () => {
    expect(store.recordUnreachable(attempt()).reason).toBe('unreachable')
    expect(store.getLiveLock('site-1', 'production', environment())).not.toBeNull()
  })

  it('keeps an unreachable lock when the details change: the IP may be what is blocked', () => {
    store.recordUnreachable(attempt())
    secret = Buffer.from('ciphertext-v2')
    expect(
      store.getLiveLock('site-1', 'production', environment({ hostname: 'other.example.com' }))
    ).not.toBeNull()
  })

  it('unlocks by hand', () => {
    store.recordAuthRejected(attempt())
    expect(store.unlock('site-1', 'production')).toBe(true)
    expect(store.getLiveLock('site-1', 'production', environment())).toBeNull()
    expect(store.unlock('site-1', 'production')).toBe(false)
  })

  it('treats a corrupt file as nothing locked', () => {
    writeFileSync(store.filePath, '{not json')
    expect(store.getLiveLock('site-1', 'production', environment())).toBeNull()
    expect(store.recordAuthRejected(attempt()).reason).toBe('auth-rejected')
  })

  it('shares state between two stores on the same file (GUI and MCP process)', () => {
    const other = createSiteEnvironmentLockStore({
      filePath: store.filePath,
      readSshSecretBytes: () => secret
    })
    other.recordAuthRejected(attempt())
    expect(store.getLiveLock('site-1', 'production', environment())).not.toBeNull()
  })

  it('lists live locks per site and skips removed environments', () => {
    store.recordAuthRejected(attempt())
    store.recordAuthRejected({ ...attempt(), environmentName: 'gone' })
    const site = { id: 'site-1', environments: { production: environment() } } as unknown as Site
    expect(Object.keys(store.liveLocksForSite(site))).toEqual(['production'])
  })

  it('keeps names containing separators apart', () => {
    store.recordAuthRejected({ ...attempt(), siteId: 'a:b', environmentName: 'c' })
    expect(store.getLiveLock('a', 'b:c', environment())).toBeNull()
  })
})
