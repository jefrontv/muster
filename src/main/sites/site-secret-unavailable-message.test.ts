import { describe, expect, it } from 'vitest'
import { siteSecretUnavailableMessage } from './site-secret-unavailable-message'

describe('siteSecretUnavailableMessage', () => {
  it('tells macOS users to restart and allow the keychain item', () => {
    const message = siteSecretUnavailableMessage('darwin')
    expect(message).toContain('keychain')
    expect(message).toContain('Always Allow')
    expect(message).not.toContain('Linux')
  })

  it('points Linux users at a keyring or the password-store switch', () => {
    const message = siteSecretUnavailableMessage('linux')
    expect(message).toContain('gnome-keyring')
    expect(message).toContain('--password-store=gnome-libsecret')
  })

  it('falls back to a restart hint on other platforms', () => {
    expect(siteSecretUnavailableMessage('win32')).toContain('Restart Muster')
  })
})
