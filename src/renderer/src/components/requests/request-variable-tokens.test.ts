import { describe, expect, it } from 'vitest'
import {
  insertVariable,
  matchVariables,
  splitVariableTokens,
  variableQueryAt
} from './request-variable-tokens'

describe('splitVariableTokens', () => {
  it('splits text around variables', () => {
    expect(splitVariableTokens('{{base}}/users/{{ id }}?x=1')).toEqual([
      { text: '{{base}}', name: 'base' },
      { text: '/users/' },
      { text: '{{ id }}', name: 'id' },
      { text: '?x=1' }
    ])
    expect(splitVariableTokens('plain')).toEqual([{ text: 'plain' }])
    expect(splitVariableTokens('')).toEqual([])
  })
})

describe('variableQueryAt', () => {
  it('finds an unfinished variable before the caret', () => {
    expect(variableQueryAt('https://{{ba', 12)).toEqual({ start: 8, query: 'ba' })
    expect(variableQueryAt('{{', 2)).toEqual({ start: 0, query: '' })
  })

  it('ignores finished variables and plain text', () => {
    expect(variableQueryAt('{{base}}/x', 10)).toBeNull()
    expect(variableQueryAt('{ba', 3)).toBeNull()
  })
})

describe('insertVariable', () => {
  it('completes the variable and places the caret after it', () => {
    expect(insertVariable('x {{ba y', { start: 2, query: 'ba' }, 6, 'baseUrl')).toEqual({
      text: 'x {{baseUrl}} y',
      caret: 13
    })
  })

  it('replaces the rest of a variable already closed after the caret', () => {
    expect(insertVariable('{{ba}}/x', { start: 0, query: 'ba' }, 4, 'base')).toEqual({
      text: '{{base}}/x',
      caret: 8
    })
  })
})

describe('matchVariables', () => {
  it('ranks prefix matches before substring matches', () => {
    const vars = { token: '1', apiToken: '2', baseUrl: '3' }
    expect(matchVariables(vars, 'tok')).toEqual(['token', 'apiToken'])
    expect(matchVariables(vars, '')).toEqual(['apiToken', 'baseUrl', 'token'])
  })
})
