import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { ProjectToolOpenTabRequest } from '../../shared/project-tool-open-tab-types'
import { pagesScopeKeyForRepo } from '../../shared/project-pages-space-key'
import { runProjectToolAgentOp, type ProjectToolAgentDeps } from './project-tool-agent-ops'
import { createProjectToolDataStore, type ProjectToolDataStore } from './project-tool-data-store'
import {
  projectToolService,
  registerProjectToolServices,
  resetProjectToolServicesForTests
} from './project-tool-services'

const PROJECT = pagesScopeKeyForRepo('repo-1')
const SOURCE = { cwd: '/work/site', agent: 'claude-code', worktreeId: null }

let data: ProjectToolDataStore
let tabs: ProjectToolOpenTabRequest[]
let responseText = '{}'

function deps(): ProjectToolAgentDeps {
  return {
    data,
    service: projectToolService,
    workspaces: () =>
      Promise.resolve({
        repos: [{ id: 'repo-1', path: '/work/site' }],
        worktrees: [{ id: 'repo-1::/work/site', path: '/work/site' }],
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

const requestsIn = (folder: string | undefined) =>
  data
    .list(PROJECT, 'requests')
    .filter((request) => request.folder === folder)
    .map((request) => request.name)
    .sort()

beforeEach(() => {
  data = createProjectToolDataStore({ rootDir: mkdtempSync(join(tmpdir(), 'muster-folder-ops-')) })
  tabs = []
  responseText = '{}'
  registerProjectToolServices({
    sendRequest: () =>
      Promise.resolve({
        status: 200,
        statusText: 'OK',
        durationMs: 12,
        sizeBytes: responseText.length,
        headers: [],
        body: { text: responseText, truncated: false }
      })
  })
})

afterEach(() => resetProjectToolServicesForTests())

describe('request folders for agents', () => {
  it('opens a request in a folder, keeps it there on update, and can skip the tab', async () => {
    const opened = await run('open_request', {
      method: 'GET',
      url: 'https://x.test/events',
      name: 'Events',
      folder: 'Red61/Events',
      save_only: true
    })
    expect(opened.tab).toBe('not opened: save_only')
    expect(tabs).toEqual([])
    await run('open_request', { request_id: opened.request_id, name: 'All events' })
    expect(requestsIn('Red61/Events')).toEqual(['All events'])
    await run('open_request', { request_id: opened.request_id, folder: '' })
    expect(requestsIn(undefined)).toEqual(['All events'])
  })

  it('saves captured values into the environment after a send', async () => {
    await run('set_request_environment', { name: 'Live', variables: { token: 'old' } })
    responseText = '{"auth":{"token":"abc"}}'
    const result = await run('open_request', {
      method: 'POST',
      url: 'https://x.test/login',
      environment: 'Live',
      send: true,
      captures: [{ variable: 'token', from: 'json', path: 'auth.token' }]
    })
    expect(result.captured).toEqual({ token: 'abc' })
    expect(data.list(PROJECT, 'request-environments')[0].variables.token).toBe('abc')
  })

  it('bulk saves without tabs and updates same-named requests in a folder', async () => {
    const first = await run('save_requests', {
      folder: 'Red61',
      requests: [
        { name: 'Events', url: 'https://x.test/events' },
        { name: 'Venues', url: 'https://x.test/venues', folder: 'Red61/Venues' }
      ]
    })
    expect(first.saved).toHaveLength(2)
    const again = (await run('save_requests', {
      folder: 'Red61',
      requests: [{ name: 'events', url: 'https://x.test/v2/events' }]
    })) as { saved: Record<string, unknown>[] }
    expect(again.saved[0].updated).toBe(true)
    expect(requestsIn('Red61')).toEqual(['events'])
    expect(tabs).toEqual([])
    await expect(run('save_requests', { requests: [{ name: 'Bad' }] })).rejects.toThrow(
      /requests\[0\]/
    )
  })

  it('creates, renames, moves and deletes folders', async () => {
    await run('request_folders', { action: 'create', path: 'Red61' })
    await run('save_requests', {
      requests: [{ name: 'Events', url: 'https://x.test/e', folder: 'Red61/Events' }]
    })
    await run('request_folders', { action: 'rename', path: 'Red61/Events', name: 'Shows' })
    expect(requestsIn('Red61/Shows')).toEqual(['Events'])
    await run('request_folders', { action: 'move', path: 'Red61/Shows', to: '' })
    expect(requestsIn('Shows')).toEqual(['Events'])
    const listed = await run('request_folders', { action: 'list' })
    expect(listed.folders).toEqual([
      { path: 'Red61', requests: 0 },
      { path: 'Shows', requests: 1 }
    ])
    await run('request_folders', { action: 'delete', path: 'Shows' })
    expect(requestsIn(undefined)).toEqual(['Events'])
    await expect(run('request_folders', { action: 'delete', path: 'Nope' })).rejects.toThrow(
      /No folder/
    )
  })

  it('imports .http text into a folder and fills environment gaps', async () => {
    const result = await run('import_http_file', {
      http_text: '@base = https://x.test\n\n### Events\nGET {{base}}/events\n',
      folder: 'red61'
    })
    expect(result.imported).toBe(1)
    expect(requestsIn('red61')).toEqual(['Events'])
    expect(result.environment).toEqual({ name: 'red61', variables_added: ['base'] })
  })

  it('stores .env values as secrets unless named plain', async () => {
    const result = await run('set_request_environment', {
      name: 'Live',
      env_values: { webKey: 'hunter2', host: 'x.test' },
      plain_names: ['host']
    })
    expect(result.secret).toEqual(['webKey'])
    expect(JSON.stringify(result)).not.toContain('hunter2')
    expect(result.from_env_file).toEqual(['webKey', 'host'])
  })

  it('refuses to unmask a saved secret, alone or among other changes', async () => {
    await run('set_request_environment', {
      name: 'Live',
      variables: { webKey: 'hunter2' },
      secret_names: ['webKey']
    })
    await expect(
      run('set_request_environment', {
        name: 'Live',
        variables: { host: 'x.test' },
        plain_names: ['webKey', 'host']
      })
    ).rejects.toThrow(/webKey is a saved secret/)
    const listed = await run('list_requests', {})
    expect(JSON.stringify(listed)).not.toContain('hunter2')
    expect(JSON.stringify(listed)).not.toContain('x.test')
  })

  it('lets a secret turn plain when the agent supplies the new value', async () => {
    await run('set_request_environment', {
      name: 'Live',
      variables: { host: 'old-secret' },
      secret_names: ['host']
    })
    const result = await run('set_request_environment', {
      name: 'Live',
      variables: { host: 'x.test' },
      plain_names: ['host']
    })
    expect(JSON.stringify(result)).toContain('x.test')
    expect(JSON.stringify(result)).not.toContain('old-secret')
  })
})
