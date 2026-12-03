import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { readEnvFileValues, readHttpImportFile } from './project-tool-request-files'

function workspace(): string {
  const root = mkdtempSync(join(tmpdir(), 'muster-request-files-'))
  mkdirSync(join(root, 'cwd'))
  writeFileSync(join(root, 'cwd', 'api.http'), 'GET https://example.test/\n')
  writeFileSync(join(root, 'cwd', '.env'), 'API_KEY=abc\nHOST=example.test\n')
  writeFileSync(join(root, 'outside.env'), 'API_KEY=leak\n')
  return root
}

describe('request files', () => {
  it('reads a .http file and names its folder after it', () => {
    const root = workspace()
    expect(readHttpImportFile(join(root, 'cwd'), 'api.http')).toEqual({
      text: 'GET https://example.test/\n',
      folder: 'api'
    })
    expect(() => readHttpImportFile(join(root, 'cwd'), 'notes.txt')).toThrow(/\.http/)
  })

  it('picks mapped .env values and reports missing keys', () => {
    const root = workspace()
    expect(readEnvFileValues(join(root, 'cwd'), '.env', { key: 'API_KEY', x: 'NOPE' })).toEqual({
      values: { key: 'abc' },
      missing: ['NOPE']
    })
  })

  it('refuses files outside the working directory, including through a symlink', () => {
    const root = workspace()
    const cwd = join(root, 'cwd')
    expect(() => readEnvFileValues(cwd, '../outside.env', null)).toThrow(/inside your working/)
    symlinkSync(join(root, 'outside.env'), join(cwd, 'linked.env'))
    expect(() => readEnvFileValues(cwd, 'linked.env', null)).toThrow(/inside your working/)
  })
})
