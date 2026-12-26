import { describe, expect, it } from 'vitest'
import type { RequestEnvironment } from '../../shared/requests-types'
import { createRequestEnvironmentCodec, type StringCipher } from './request-environment-secrets'

const reverse = (text: string): string => [...text].toReversed().join('')
const cipher = (available: boolean): StringCipher => ({
  available: () => available,
  encrypt: (text) => Buffer.from(reverse(text)),
  decrypt: (data) => reverse(data.toString())
})

const environment: RequestEnvironment = {
  id: 'e1',
  projectId: 'repo:r1',
  name: 'Local',
  variables: { HOST: 'example.com', TOKEN: 'abc123', EMPTY: '' },
  secretNames: ['TOKEN', 'EMPTY']
}

const codecInput = (stored: RequestEnvironment): RequestEnvironment => ({
  ...stored,
  variables: { ...stored.variables, TOKEN: '' }
})

describe('createRequestEnvironmentCodec', () => {
  it('encrypts only secret values and decrypts them back', () => {
    const codec = createRequestEnvironmentCodec(cipher(true))
    const stored = codec.encode(environment)
    expect(stored.variables.HOST).toBe('example.com')
    expect(stored.variables.TOKEN).toMatch(/^enc:v1:/)
    expect(stored.variables.TOKEN).not.toContain('abc123')
    expect(stored.variables.EMPTY).toBe('')
    expect(codec.decode(stored)).toEqual(environment)
  })

  it('keeps plaintext when no keychain is available', () => {
    const codec = createRequestEnvironmentCodec(cipher(false))
    expect(codec.encode(environment)).toEqual(environment)
  })

  describe('when the keychain refuses', () => {
    const stored = createRequestEnvironmentCodec(cipher(true)).encode(environment)
    const lockedCodec = (available = true) =>
      createRequestEnvironmentCodec({
        ...cipher(available),
        decrypt: () => {
          throw new Error('keychain changed')
        }
      })

    it('reports the secret as unreadable instead of plainly empty', () => {
      const shown = lockedCodec().decode(stored)
      expect(shown.variables.TOKEN).toBe('')
      expect(shown.unreadableSecrets).toEqual(['TOKEN'])
    })

    it.each([true, false])('saves the original ciphertext back (keychain listed: %s)', (up) => {
      const codec = lockedCodec(up)
      expect(codec.encode(codec.decode(stored), stored)).toEqual(stored)
    })

    it('keeps the ciphertext and its secret flag when a blank is saved as a plain value', () => {
      const saved = lockedCodec().encode({ ...codecInput(stored), secretNames: [] }, stored)
      expect(saved.variables.TOKEN).toBe(stored.variables.TOKEN)
      expect(saved.secretNames).toContain('TOKEN')
    })

    it('takes a new value, and lets the variable be removed', () => {
      const codec = lockedCodec()
      const shown = codec.decode(stored)
      const replaced = codec.encode(
        { ...shown, variables: { ...shown.variables, TOKEN: 'new' } },
        stored
      )
      expect(createRequestEnvironmentCodec(cipher(true)).decode(replaced).variables.TOKEN).toBe(
        'new'
      )
      expect(codec.encode({ ...shown, variables: {}, secretNames: [] }, stored).variables).toEqual(
        {}
      )
    })

    it('still keeps the ciphertext when the keychain recovers between read and save', () => {
      let locked = true
      const codec = createRequestEnvironmentCodec({
        ...cipher(true),
        decrypt: (data) => {
          if (locked) {
            throw new Error('locked')
          }
          return cipher(true).decrypt(data)
        }
      })
      const shown = codec.decode(stored)
      locked = false
      expect(codec.encode(shown, stored).variables.TOKEN).toBe(stored.variables.TOKEN)
    })
  })

  it('still clears a readable secret', () => {
    const codec = createRequestEnvironmentCodec(cipher(true))
    const stored = codec.encode(environment)
    const cleared = { ...environment, variables: { ...environment.variables, TOKEN: '' } }
    expect(codec.encode(cleared, stored).variables.TOKEN).toBe('')
  })
})
