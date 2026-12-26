import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { ProjectToolDataChange } from '../../shared/project-tool-data-types'
import type { LighthouseNote } from '../../shared/lighthouse-types'
import type { RequestHistoryEntry } from '../../shared/requests-types'
import { createRequestEnvironmentCodec } from '../requests/request-environment-secrets'
import { createProjectToolDataStore, ProjectToolDataError } from './project-tool-data-store'

const PROJECT = 'repo:repo-1'

function note(markdown: string, id?: string): Omit<LighthouseNote, 'id'> & { id?: string } {
  return {
    ...(id ? { id } : {}),
    runId: 'run-1',
    target: { kind: 'audit', auditId: 'unused-javascript' },
    markdown,
    author: { kind: 'agent', name: 'Claude' },
    createdAt: 1
  }
}

function history(index: number): RequestHistoryEntry {
  return {
    id: `h-${index}`,
    projectId: PROJECT,
    requestId: null,
    method: 'GET',
    url: `https://example.com/${index}`,
    status: 200,
    durationMs: 10,
    sentAt: index
  }
}

describe('project tool data store', () => {
  let rootDir: string
  let nextId: number

  beforeEach(() => {
    rootDir = mkdtempSync(join(tmpdir(), 'project-tool-data-'))
    nextId = 0
  })

  afterEach(() => {
    rmSync(rootDir, { recursive: true, force: true })
  })

  function store() {
    return createProjectToolDataStore({ rootDir, newId: () => `id-${++nextId}` })
  }

  it('assigns ids, lists, gets and replaces records', () => {
    const data = store()
    const saved = data.save(PROJECT, 'lighthouse-notes', note('First'))
    expect(saved.id).toBe('id-1')
    data.save(PROJECT, 'lighthouse-notes', note('Second'))
    data.save(PROJECT, 'lighthouse-notes', { ...saved, markdown: 'Edited' })

    expect(data.list(PROJECT, 'lighthouse-notes').map((n) => n.markdown)).toEqual([
      'Edited',
      'Second'
    ])
    expect(data.get(PROJECT, 'lighthouse-notes', 'id-1')?.markdown).toBe('Edited')
    expect(data.get(PROJECT, 'lighthouse-notes', 'missing')).toBeNull()
  })

  it('keeps projects and collections apart and survives a new store instance', () => {
    store().save(PROJECT, 'lighthouse-notes', note('Kept'))
    const reopened = store()
    expect(reopened.list(PROJECT, 'lighthouse-notes')).toHaveLength(1)
    expect(reopened.list('repo:repo-2', 'lighthouse-notes')).toEqual([])
    expect(reopened.list(PROJECT, 'requests')).toEqual([])
  })

  it('deletes records and reports whether anything was removed', () => {
    const data = store()
    data.save(PROJECT, 'lighthouse-notes', note('Gone', 'n1'))
    expect(data.remove(PROJECT, 'lighthouse-notes', 'n1')).toBe(true)
    expect(data.remove(PROJECT, 'lighthouse-notes', 'n1')).toBe(false)
    expect(data.list(PROJECT, 'lighthouse-notes')).toEqual([])
  })

  it('emits a change for every save and delete', () => {
    const data = store()
    const changes: ProjectToolDataChange[] = []
    const stop = data.onChanged((change) => changes.push(change))
    data.save(PROJECT, 'lighthouse-notes', note('A', 'n1'))
    data.remove(PROJECT, 'lighthouse-notes', 'n1')
    stop()
    data.save(PROJECT, 'lighthouse-notes', note('B'))
    expect(changes).toEqual([
      { projectId: PROJECT, collection: 'lighthouse-notes', id: 'n1', kind: 'saved' },
      { projectId: PROJECT, collection: 'lighthouse-notes', id: 'n1', kind: 'deleted' }
    ])
  })

  it('keeps only the newest request history entries', () => {
    const data = store()
    for (let i = 0; i < 205; i += 1) {
      data.save(PROJECT, 'request-history', history(i))
    }
    const kept = data.list(PROJECT, 'request-history')
    expect(kept).toHaveLength(200)
    expect(kept[0]?.id).toBe('h-5')
  })

  it('rejects unknown projects, collections and unsafe ids', () => {
    const data = store()
    expect(() => data.list('not-a-project', 'requests')).toThrow(ProjectToolDataError)
    // @ts-expect-error unknown collection
    expect(() => data.list(PROJECT, 'secrets')).toThrow(ProjectToolDataError)
    expect(() => data.save(PROJECT, 'lighthouse-notes', note('x', '../escape'))).toThrow(
      ProjectToolDataError
    )
  })

  it('stores large files under safe names and leaves no temp files', () => {
    const data = store()
    expect(data.writeFile(PROJECT, 'run-1.report.json', '{"lhr":1}')).toBe('run-1.report.json')
    expect(data.readFile(PROJECT, 'run-1.report.json')).toBe('{"lhr":1}')
    expect(data.readFile(PROJECT, 'missing.json')).toBeNull()
    expect(() => data.writeFile(PROJECT, '../outside.json', 'x')).toThrow(ProjectToolDataError)
    data.deleteFile(PROJECT, 'run-1.report.json')
    expect(data.readFile(PROJECT, 'run-1.report.json')).toBeNull()

    data.save(PROJECT, 'lighthouse-notes', note('A'))
    const [projectDir] = readdirSync(rootDir)
    expect(readdirSync(join(rootDir, projectDir)).filter((name) => name.endsWith('.tmp'))).toEqual(
      []
    )
  })

  it('treats a corrupt collection file as empty', () => {
    const data = store()
    data.save(PROJECT, 'lighthouse-notes', note('A'))
    const [projectDir] = readdirSync(rootDir)
    writeFileSync(join(rootDir, projectDir, 'lighthouse-notes.json'), '{not json')
    expect(data.list(PROJECT, 'lighthouse-notes')).toEqual([])
  })
})

describe('project tool data store codecs', () => {
  it('stores the encoded record and returns the decoded one', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ptd-codec-'))
    try {
      const store = createProjectToolDataStore({
        rootDir: dir,
        newId: () => 'env-1',
        codecs: {
          'request-environments': {
            encode: (env) => ({ ...env, variables: { TOKEN: 'stored' } }),
            decode: (env) => ({ ...env, variables: { TOKEN: 'plain' } })
          }
        }
      })
      store.save(PROJECT, 'request-environments', {
        projectId: PROJECT,
        name: 'Local',
        variables: { TOKEN: 'plain' },
        secretNames: ['TOKEN']
      })
      const projectDir = readdirSync(dir)[0]
      const onDisk = readFileSync(join(dir, projectDir, 'request-environments.json'), 'utf-8')
      expect(onDisk).toContain('stored')
      expect(onDisk).not.toContain('plain')
      expect(store.get(PROJECT, 'request-environments', 'env-1')?.variables.TOKEN).toBe('plain')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('keeps unreadable secrets of every environment when one is saved', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ptd-locked-'))
    let locked = false
    const open = () =>
      createProjectToolDataStore({
        rootDir: dir,
        codecs: {
          'request-environments': createRequestEnvironmentCodec({
            available: () => true,
            encrypt: (text) => Buffer.from(`c:${text}`),
            decrypt: (data) => {
              if (locked) {
                throw new Error('locked')
              }
              return data.toString().slice(2)
            }
          })
        }
      })
    const env = (id: string) => ({
      id,
      projectId: PROJECT,
      name: id,
      variables: { TOKEN: `secret-${id}` },
      secretNames: ['TOKEN']
    })
    try {
      open().save(PROJECT, 'request-environments', env('a'))
      open().save(PROJECT, 'request-environments', env('b'))
      locked = true
      const store = open()
      const [a] = store.list(PROJECT, 'request-environments')
      store.save(PROJECT, 'request-environments', { ...a, name: 'renamed' })
      const projectDir = readdirSync(dir)[0]
      const onDisk = readFileSync(join(dir, projectDir, 'request-environments.json'), 'utf-8')
      expect(onDisk).not.toContain('unreadableSecrets')
      locked = false
      expect(
        open()
          .list(PROJECT, 'request-environments')
          .map((e) => [e.name, e.variables.TOKEN])
      ).toEqual([
        ['renamed', 'secret-a'],
        ['b', 'secret-b']
      ])
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
