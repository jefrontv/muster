// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SiteEnvironmentLock } from '../../../../shared/site-environment-lock-types'

const unlock = vi.fn(async () => null)
vi.mock('@/store', () => ({
  useAppStore: (select: (state: { unlockSiteEnvironment: typeof unlock }) => unknown) =>
    select({ unlockSiteEnvironment: unlock })
}))

import { SiteEnvironmentLockBanner } from './SiteEnvironmentLockBanner'

const lock: SiteEnvironmentLock = {
  siteId: 'site-1',
  environment: 'production',
  reason: 'auth-rejected',
  lockedAt: Date.now() - 5 * 60_000,
  target: 'deploy@web.example.com:22',
  detail: 'All configured authentication methods failed',
  source: 'agent:run_ssh_command',
  credentialFingerprint: 'f'
}

afterEach(cleanup)

describe('SiteEnvironmentLockBanner', () => {
  it('says what locked it and why', () => {
    render(<SiteEnvironmentLockBanner lock={lock} />)
    expect(screen.getByRole('alert').textContent).toContain('rejected the login')
    expect(screen.getByRole('alert').textContent).toContain('deploy@web.example.com:22')
    expect(screen.getByRole('alert').textContent).toContain('run_ssh_command')
  })

  it('unlocks only after the confirm', async () => {
    render(<SiteEnvironmentLockBanner lock={lock} />)
    fireEvent.click(screen.getByRole('button', { name: /Unlock anyway/ }))
    expect(unlock).not.toHaveBeenCalled()
    fireEvent.click(await screen.findByRole('button', { name: /^Unlock$/ }))
    await waitFor(() => expect(unlock).toHaveBeenCalledWith('site-1', 'production'))
  })
})
