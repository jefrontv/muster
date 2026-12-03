import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { call, createFakeContext } from './site-mcp-fake-context'

function contextIn(files: Record<string, string>) {
  const cwd = mkdtempSync(join(tmpdir(), 'muster-mcp-request-'))
  for (const [name, text] of Object.entries(files)) {
    writeFileSync(join(cwd, name), text)
  }
  const ops: { op: string; args: Record<string, unknown> }[] = []
  const context = {
    ...createFakeContext(),
    cwd,
    projectToolOp: (op: string, args: Record<string, unknown>) => {
      ops.push({ op, args })
      return Promise.resolve({ op })
    }
  }
  return { context, ops }
}

describe('Requests tools that read files', () => {
  it('passes a .http file to the import op with a folder named after it', async () => {
    const { context, ops } = contextIn({ 'red61.http': 'GET https://example.test/\n' })
    const outcome = await call(context, 'import_http_file', { path: 'red61.http' })
    expect(outcome.isError).toBe(false)
    expect(ops).toEqual([
      {
        op: 'import_http_file',
        args: { http_text: 'GET https://example.test/\n', folder: 'red61' }
      }
    ])
  })

  it('sends .env values to the op but never back to the agent', async () => {
    const { context, ops } = contextIn({ '.env': 'RED61_KEY=hunter2\n' })
    const outcome = await call(context, 'set_request_environment', {
      name: 'Live',
      from_env_file: '.env',
      map: { webKey: 'RED61_KEY', other: 'MISSING' }
    })
    expect(ops[0]).toEqual({
      op: 'set_request_environment',
      args: { name: 'Live', env_values: { webKey: 'hunter2' } }
    })
    expect(outcome.text).not.toContain('hunter2')
    expect(outcome.payload.missing_env_keys).toEqual(['MISSING'])
  })
})
