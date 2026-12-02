// Encrypts secret environment values at rest with the OS keychain (Electron safeStorage) when one is available.
import type { RequestEnvironment } from '../../shared/requests-types'

export type StringCipher = {
  available: () => boolean
  encrypt: (text: string) => Buffer
  decrypt: (data: Buffer) => string
}

const PREFIX = 'enc:v1:'

function mapSecrets(
  environment: RequestEnvironment,
  map: (value: string) => string
): RequestEnvironment {
  if (!environment.secretNames?.length || !environment.variables) {
    return environment
  }
  const variables = { ...environment.variables }
  for (const name of environment.secretNames) {
    if (typeof variables[name] === 'string' && variables[name] !== '') {
      variables[name] = map(variables[name])
    }
  }
  return { ...environment, variables }
}

export function createRequestEnvironmentCodec(cipher: StringCipher) {
  return {
    // Why: without a keychain (some Linux setups) values stay plaintext rather than being lost.
    encode: (environment: RequestEnvironment): RequestEnvironment =>
      cipher.available()
        ? mapSecrets(environment, (value) => PREFIX + cipher.encrypt(value).toString('base64'))
        : environment,
    decode: (environment: RequestEnvironment): RequestEnvironment =>
      mapSecrets(environment, (value) => {
        if (!value.startsWith(PREFIX)) {
          return value
        }
        try {
          return cipher.decrypt(Buffer.from(value.slice(PREFIX.length), 'base64'))
        } catch {
          return ''
        }
      })
  }
}
