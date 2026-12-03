import { describe, expect, it } from 'vitest'
import {
  parseAgentCaptures,
  parseAgentFolder,
  parseEnvFile,
  pickEnvValues
} from './project-tool-request-extras'

describe('request extras', () => {
  it('reads folders: omitted keeps, empty means top level', () => {
    expect(parseAgentFolder({})).toBeUndefined()
    expect(parseAgentFolder({ folder: '' })).toBe('')
    expect(parseAgentFolder({ folder: ' Red61 / Events ' })).toBe('Red61/Events')
    expect(() => parseAgentFolder({ folder: 3 })).toThrow()
  })

  it('validates captures', () => {
    expect(
      parseAgentCaptures({ captures: [{ variable: 'id', from: 'xml', path: 'value/id' }] })
    ).toEqual([{ variable: 'id', source: 'xml', path: 'value/id', enabled: true }])
    expect(() =>
      parseAgentCaptures({ captures: [{ variable: 'bad name', from: 'xml', path: 'a' }] })
    ).toThrow()
    expect(() =>
      parseAgentCaptures({ captures: [{ variable: 'a', from: 'regex', path: '(' }] })
    ).toThrow()
  })

  it('parses .env files and maps keys', () => {
    const env = parseEnvFile(
      'export RED61_LIVE_API_KEY="abc def"\n# comment\nPLAIN=1 # note\nSINGLE=\'x#y\'\n'
    )
    expect(env).toEqual({ RED61_LIVE_API_KEY: 'abc def', PLAIN: '1', SINGLE: 'x#y' })
    expect(pickEnvValues(env, { webKey: 'RED61_LIVE_API_KEY', other: 'NOPE' })).toEqual({
      values: { webKey: 'abc def' },
      missing: ['NOPE']
    })
    expect(pickEnvValues(env, 'webKey=PLAIN').values).toEqual({ webKey: '1' })
  })
})
