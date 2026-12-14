import { describe, expect, it, vi } from 'vitest'
import type { SiteEnvironmentLock } from '../../../shared/site-environment-lock-types'
import { SiteEnvironmentLockedError } from '../pipeline-contract'
import { call, createFakeContext } from './site-mcp-fake-context'

const LOCK: SiteEnvironmentLock = {
  siteId: 'site-1',
  environment: 'main',
  reason: 'auth-rejected',
  lockedAt: Date.UTC(2026, 11, 14, 3, 20),
  target: 'deploy@acme.example.com:22',
  detail: 'All configured authentication methods failed',
  source: 'agent:run_ssh_command',
  credentialFingerprint: 'f'
}

function lockedContext() {
  const context = createFakeContext()
  const summarize = context.summarize
  context.summarize = async (site) => ({ ...(await summarize(site)), locks: { main: LOCK } })
  const openSshSession = vi.fn(context.openSshSession)
  context.openSshSession = openSshSession
  return { context, openSshSession }
}

describe('locked environments over MCP', () => {
  it('run_ssh_command refuses without opening a session, and confirm/env do not override', async () => {
    const { context, openSshSession } = lockedContext()
    for (const args of [
      { command: 'whoami' },
      { command: 'whoami', env: 'main' },
      { command: 'whoami', env: 'main', confirm: true }
    ]) {
      const { payload } = await call(context, 'run_ssh_command', args)
      expect(payload).toMatchObject({
        ok: false,
        blocked: true,
        locked: true,
        environment: 'main',
        target: LOCK.target,
        lock_reason: 'auth-rejected'
      })
      expect(payload.blocked_by).toContain('environment-locked')
      expect(payload.message).toMatch(/Do not retry/)
    }
    expect(openSshSession).not.toHaveBeenCalled()
  })

  it('set_deployment_fields refuses connection fields on a locked environment', async () => {
    const { context } = lockedContext()
    const { isError, payload } = await call(context, 'set_deployment_fields', {
      fields: { hostname: 'other.example.com' },
      env: 'main'
    })
    expect(isError).toBe(true)
    expect(payload).toMatchObject({ locked: true, environment: 'main' })
    const site = context.store.getSite('site-1')
    expect(site?.environments.main?.hostname).not.toBe('other.example.com')
  })

  it('set_deployment_fields still edits non-connection fields', async () => {
    const { context } = lockedContext()
    const { isError } = await call(context, 'set_deployment_fields', {
      fields: { root_path: 'www' },
      env: 'main'
    })
    expect(isError).toBe(false)
  })

  it('turns a lock raised mid-call into the structured refusal', async () => {
    const context = createFakeContext()
    context.openSshSession = async () => {
      throw new SiteEnvironmentLockedError(LOCK, 'locked')
    }
    const { isError, payload } = await call(context, 'run_ssh_command', {
      command: 'whoami',
      env: 'main'
    })
    expect(isError).toBe(true)
    expect(payload).toMatchObject({ locked: true, blocked_by: ['environment-locked'] })
  })
})
