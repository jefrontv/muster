import { describe, expect, it } from 'vitest'
import { hideSecretVariables, secretVariableNames } from './request-secret-variables'

describe('hideSecretVariables', () => {
  const values = { HOST: 'example.com', TOKEN: 'abc' }
  const secrets = secretVariableNames(['TOKEN'])

  it('masks secret values', () => {
    expect(hideSecretVariables(values, secrets, '***')).toEqual({
      HOST: 'example.com',
      TOKEN: '***'
    })
  })

  it('drops secret values so placeholders stay unresolved', () => {
    expect(hideSecretVariables(values, secrets, null)).toEqual({ HOST: 'example.com' })
  })
})
