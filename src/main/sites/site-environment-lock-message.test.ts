import { describe, expect, it } from 'vitest'
import {
  classifySshConnectFailure,
  environmentLockToolFields
} from './site-environment-lock-message'

describe('classifySshConnectFailure', () => {
  it.each([
    [
      Object.assign(new Error('All configured authentication methods failed'), {
        level: 'client-authentication'
      }),
      'auth'
    ],
    [new Error('Permission denied (publickey,password).'), 'auth'],
    [
      Object.assign(new Error('connect ECONNREFUSED 1.2.3.4:22'), { code: 'ECONNREFUSED' }),
      'unreachable'
    ],
    [Object.assign(new Error('connect ETIMEDOUT'), { code: 'ETIMEDOUT' }), 'unreachable'],
    [new Error('Timed out while waiting for handshake'), 'unreachable'],
    [
      Object.assign(new Error('getaddrinfo ENOTFOUND typo.example'), { code: 'ENOTFOUND' }),
      'other'
    ],
    [Object.assign(new Error('connect ENETUNREACH'), { code: 'ENETUNREACH' }), 'other'],
    ['not an error', 'other']
  ])('classifies %s', (error, kind) => {
    expect(classifySshConnectFailure(error)).toBe(kind)
  })
})

describe('environmentLockToolFields', () => {
  it('tells the agent not to retry by any route', () => {
    const fields = environmentLockToolFields({
      siteId: 's',
      environment: 'production',
      reason: 'auth-rejected',
      lockedAt: Date.UTC(2026, 11, 14),
      target: 'deploy@web:22',
      detail: '',
      source: 'agent',
      credentialFingerprint: 'x'
    })
    expect(fields).toMatchObject({ ok: false, locked: true, blocked_by: ['environment-locked'] })
    expect(fields.message).toMatch(/Do not retry/)
    expect(fields.message).toMatch(/raw ssh/)
  })
})
