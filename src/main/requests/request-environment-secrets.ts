// Encrypts secret environment values at rest with the OS keychain (Electron safeStorage) when one is available.
import type { RequestEnvironment } from '../../shared/requests-types'

export type StringCipher = {
  available: () => boolean
  encrypt: (text: string) => Buffer
  decrypt: (data: Buffer) => string
}

const PREFIX = 'enc:v1:'

export function createRequestEnvironmentCodec(cipher: StringCipher) {
  // Why: sticky until relaunch, so a save after the keychain recovers can't store the blank it was shown.
  const unreadable = new Set<string>()

  function decrypt(stored: string): string | null {
    if (unreadable.has(stored)) {
      return null
    }
    try {
      return cipher.decrypt(Buffer.from(stored.slice(PREFIX.length), 'base64'))
    } catch {
      unreadable.add(stored)
      return null
    }
  }

  return {
    /** `stored` is the record on disk; its unreadable ciphertext outlives a blank value. */
    encode: (environment: RequestEnvironment, stored?: RequestEnvironment): RequestEnvironment => {
      const { unreadableSecrets: _, ...record } = environment
      if (!record.variables) {
        return record
      }
      const variables = { ...record.variables }
      const secretNames = new Set(record.secretNames ?? [])
      // Why: without a keychain (some Linux setups) values stay plaintext rather than being lost.
      const available = secretNames.size > 0 && cipher.available()
      for (const [name, value] of Object.entries(variables)) {
        const previous = stored?.variables?.[name]
        if (
          value === '' &&
          stored?.secretNames?.includes(name) &&
          previous?.startsWith(PREFIX) &&
          decrypt(previous) === null
        ) {
          variables[name] = previous
          secretNames.add(name)
        } else if (available && value !== '' && secretNames.has(name)) {
          variables[name] = PREFIX + cipher.encrypt(value).toString('base64')
        }
      }
      return {
        ...record,
        variables,
        ...(secretNames.size > 0 ? { secretNames: [...secretNames] } : {})
      }
    },
    decode: (environment: RequestEnvironment): RequestEnvironment => {
      if (!environment.secretNames?.length || !environment.variables) {
        return environment
      }
      const variables = { ...environment.variables }
      const unreadableSecrets: string[] = []
      for (const name of environment.secretNames) {
        const value = variables[name]
        if (typeof value !== 'string' || !value.startsWith(PREFIX)) {
          continue
        }
        const plain = decrypt(value)
        variables[name] = plain ?? ''
        if (plain === null) {
          unreadableSecrets.push(name)
        }
      }
      return {
        ...environment,
        variables,
        ...(unreadableSecrets.length > 0 ? { unreadableSecrets } : {})
      }
    }
  }
}
