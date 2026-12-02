import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseAgentRequestDraft } from './project-tool-agent-input'
import {
  requestDraftToHttpFile,
  resolveHttpFilePath,
  writeHttpFile
} from './project-tool-http-file'

describe('requestDraftToHttpFile', () => {
  it('writes method, url with query, headers and a json body', () => {
    const draft = parseAgentRequestDraft({
      method: 'POST',
      url: '{{baseUrl}}/users?x=1',
      query: { q: 'a b', id: '{{id}}' },
      headers: { Authorization: 'Bearer t' },
      body: { json: { name: 'Ada' } },
      name: 'Create user'
    })
    expect(requestDraftToHttpFile(draft)).toBe(
      [
        '### Create user',
        'POST {{baseUrl}}/users?x=1&q=a%20b&id={{id}}',
        'Authorization: Bearer t',
        'Content-Type: application/json',
        '',
        '{',
        '  "name": "Ada"',
        '}',
        ''
      ].join('\n')
    )
  })

  it('encodes form bodies and respects an explicit content type', () => {
    const draft = parseAgentRequestDraft({
      method: 'POST',
      url: 'https://x.test',
      headers: { 'content-type': 'application/x-www-form-urlencoded; charset=utf-8' },
      body: { form: { a: '1&2' } }
    })
    expect(requestDraftToHttpFile(draft)).toBe(
      '### POST x.test\nPOST https://x.test\ncontent-type: application/x-www-form-urlencoded; charset=utf-8\n\na=1%262\n'
    )
  })
})

describe('resolveHttpFilePath', () => {
  it('keeps the file inside cwd with a .http or .rest name', () => {
    expect(resolveHttpFilePath('/work/site', 'requests/a.http')).toBe(
      join('/work/site', 'requests', 'a.http')
    )
    expect(() => resolveHttpFilePath('/work/site', '../a.http')).toThrow(/inside/)
    expect(() => resolveHttpFilePath('/work/site', '/tmp/a.http')).toThrow(/inside/)
    expect(() => resolveHttpFilePath('/work/site', 'a.json')).toThrow(/\.http/)
  })

  it('writes the file, creating folders', () => {
    const cwd = mkdtempSync(join(tmpdir(), 'muster-http-file-'))
    const written = writeHttpFile(
      cwd,
      'api/ping.http',
      parseAgentRequestDraft({ url: 'https://x.test/ping' })
    )
    expect(readFileSync(written, 'utf-8')).toBe('### GET x.test/ping\nGET https://x.test/ping\n')
  })
})
