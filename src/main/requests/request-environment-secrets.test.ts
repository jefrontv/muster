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

  it('blanks a value that can no longer be decrypted', () => {
    const codec = createRequestEnvironmentCodec({
      ...cipher(true),
      decrypt: () => {
        throw new Error('keychain changed')
      }
    })
    expect(codec.decode(codec.encode(environment)).variables.TOKEN).toBe('')
  })
})
