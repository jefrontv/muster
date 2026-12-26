import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { ProjectToolOpenTabRequest } from '../../shared/project-tool-open-tab-types'
import { pagesScopeKeyForRepo } from '../../shared/project-pages-space-key'
import type { RequestSendInput } from '../../shared/requests-api-types'
import { runProjectToolAgentOp, type ProjectToolAgentDeps } from './project-tool-agent-ops'
import { createProjectToolDataStore, type ProjectToolDataStore } from './project-tool-data-store'
import {
  projectToolService,
  registerProjectToolServices,
  resetProjectToolServicesForTests
} from './project-tool-services'

const PROJECT = pagesScopeKeyForRepo('repo-1')
const WORKTREE = 'repo-1::/work/site'
const SOURCE = { cwd: '/work/site', agent: 'claude-code', worktreeId: null }

let data: ProjectToolDataStore
let tabs: ProjectToolOpenTabRequest[]
let sends: RequestSendInput[]

function deps(): ProjectToolAgentDeps {
  return {
    data,
    service: projectToolService,
    workspaces: () =>
      Promise.resolve({
        repos: [{ id: 'repo-1', path: '/work/site' }],
        worktrees: [{ id: WORKTREE, path: '/work/site' }],
        folderWorkspaces: []
      }),
    openTab: (request) => {
      tabs.push(request)
      return true
    },
    now: () => 7_000,
    newId: () => 'send-1'
  }
}

const run = (op: Parameters<typeof runProjectToolAgentOp>[1], args: Record<string, unknown>) =>
  runProjectToolAgentOp(deps(), op, args, SOURCE) as Promise<Record<string, unknown>>

beforeEach(() => {
  data = createProjectToolDataStore({ rootDir: mkdtempSync(join(tmpdir(), 'muster-request-ops-')) })
  tabs = []
  sends = []
  registerProjectToolServices({
    sendRequest: (input) => {
      sends.push(input)
      return Promise.resolve({
        status: 200,
        statusText: 'OK',
        durationMs: 12,
        sizeBytes: 2,
        headers: [],
        body: { text: '{}', truncated: false }
      })
    }
  })
})

afterEach(() => {
  resetProjectToolServicesForTests()
})

describe('set_request_environment', () => {
  it('creates, merges and masks secrets in what it returns', async () => {
    const created = await run('set_request_environment', {
      name: 'Local',
      variables: { baseUrl: 'https://site.test', token: 'abc' },
      secret_names: ['token']
    })
    expect(created).toMatchObject({
      name: 'Local',
      created: true,
      variables: { baseUrl: 'https://site.test', token: '••••••' },
      secret: ['token']
    })
    const updated = await run('set_request_environment', {
      name: 'local',
      variables: { page: '2' },
      remove: 'baseUrl'
    })
    expect(updated.created).toBeUndefined()
    const [stored] = data.list(PROJECT, 'request-environments')
    expect(stored.variables).toEqual({ token: 'abc', page: '2' })
    expect(stored.secretNames).toEqual(['token'])
  })

  it('rejects names a placeholder cannot use', async () => {
    await expect(
      run('set_request_environment', { name: 'Local', variables: { 'bad name': 'x' } })
    ).rejects.toThrow(/not a valid name/)
  })
})

describe('open_request with request_id and environment', () => {
  it('updates only the fields passed and renames', async () => {
    const first = await run('open_request', {
      method: 'GET',
      url: 'https://site.test/a',
      headers: { Accept: 'application/json' }
    })
    const second = await run('open_request', {
      request_id: first.request_id,
      name: 'Renamed',
      url: 'https://site.test/b'
    })
    expect(second).toMatchObject({ request_id: first.request_id, name: 'Renamed', updated: true })
    const saved = data.list(PROJECT, 'requests')
    expect(saved).toHaveLength(1)
    expect(saved[0]).toMatchObject({ url: 'https://site.test/b', method: 'GET' })
    expect(saved[0].headers).toEqual([{ name: 'Accept', value: 'application/json', enabled: true }])
  })

  it('sends with the environment and keeps secrets out of history', async () => {
    await run('set_request_environment', {
      name: 'Local',
      variables: { baseUrl: 'https://site.test', token: 'abc' },
      secret_names: 'token'
    })
    const result = await run('open_request', {
      url: '{{baseUrl}}/api?key={{token}}&x={{missing}}',
      environment: 'Local',
      send: true
    })
    expect(sends[0].url).toBe('https://site.test/api?key=abc&x={{missing}}')
    expect(sends[0].historyUrl).toBe('https://site.test/api?key={{token}}&x={{missing}}')
    expect(result).toMatchObject({ environment: 'Local', unresolved_variables: ['missing'] })
    expect(tabs[0].environment).toEqual({
      projectId: PROJECT,
      id: data.list(PROJECT, 'request-environments')[0].id
    })
  })

  it('names the fix for an unknown environment or request', async () => {
    await expect(
      run('open_request', { url: 'https://site.test', environment: 'Nope' })
    ).rejects.toThrow(/set_request_environment/)
    await expect(run('open_request', { request_id: 'missing' })).rejects.toThrow(/list_requests/)
  })
})

describe('list_requests', () => {
  it('lists requests, masked environments and one request in full', async () => {
    const opened = await run('open_request', {
      method: 'POST',
      url: 'https://site.test/a',
      body: { raw: 'hi', content_type: 'text/plain' }
    })
    await run('set_request_environment', {
      name: 'Local',
      variables: { k: 'v' },
      secret_names: 'k'
    })
    const listed = await run('list_requests', {})
    expect(listed.requests).toEqual([
      {
        request_id: opened.request_id,
        name: 'POST site.test/a',
        method: 'POST',
        url: 'https://site.test/a'
      }
    ])
    expect(listed.environments).toMatchObject([{ name: 'Local', variables: { k: '••••••' } }])
    const one = await run('list_requests', { request_id: opened.request_id })
    expect(one.body).toEqual({ raw: 'hi', content_type: 'text/plain' })
  })
})

describe('unreadable secrets', () => {
  it('refuses to send a request that needs one, and sends one that does not', async () => {
    data.save(PROJECT, 'request-environments', {
      projectId: PROJECT,
      name: 'Local',
      variables: { token: '' },
      secretNames: ['token'],
      unreadableSecrets: ['token']
    })
    const base = { method: 'GET', environment: 'Local', send: true }
    const refused = await run('open_request', { ...base, url: 'https://site.test/?t={{token}}' })
    expect(refused.send_error).toContain('could not decrypt token')
    expect(sends).toHaveLength(0)
    await run('open_request', { ...base, url: 'https://site.test/' })
    expect(sends).toHaveLength(1)
  })
})
