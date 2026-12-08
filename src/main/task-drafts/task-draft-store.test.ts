import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createTaskDraftStore } from './task-draft-store'

const source = { kind: 'agent' as const, agent: 'claude-code', cwd: '/repo' }
let dir: string
let clock = 1000

function makeStore() {
  return createTaskDraftStore({ dataDir: dir, downloadsDir: dir, now: () => clock })
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'task-drafts-'))
  clock = 1000
})

afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
})

describe('task draft store', () => {
  it('queues with defaults and numbers waiting drafts', () => {
    const store = makeStore()
    const draft = store.queue({ projectId: 7, fields: { name: 'Fix footer' }, source })
    expect(draft).toMatchObject({
      number: 1,
      name: 'Fix footer',
      taskListId: null,
      labelNames: [],
      status: 'waiting',
      version: 1,
      editedBy: 'agent'
    })
    expect(draft.id.startsWith('task-draft-')).toBe(true)
  })

  it('keeps same-named drafts apart, each with its own id', () => {
    const store = makeStore()
    const first = store.queue({ projectId: 7, fields: { name: 'Fix footer' }, source })
    const second = store.queue({
      projectId: 7,
      fields: { name: 'Fix footer', bodyHtml: '<p>More</p>' },
      source
    })
    expect(second.id).not.toBe(first.id)
    expect(second).toMatchObject({ number: 2, version: 1, bodyText: 'More' })
    expect(store.list().map((d) => d.number)).toEqual([1, 2])
  })

  it('refuses an agent amend that would overwrite the user edit', () => {
    const store = makeStore()
    const draft = store.queue({ projectId: 7, fields: { name: 'A' }, source })
    expect(store.update({ id: draft.id, baseVersion: 1, fields: { name: 'B' } }).ok).toBe(true)
    expect(() => store.amend({ draft: '1', fields: { name: 'C' }, source })).toThrow(/user edited/)
    expect(store.amend({ draft: '1', fields: { name: 'C' }, baseVersion: 2, source }).name).toBe(
      'C'
    )
  })

  it('answers a stale user edit with the current draft', () => {
    const store = makeStore()
    const draft = store.queue({ projectId: 7, fields: { name: 'A' }, source })
    store.amend({ draft: draft.id, fields: { name: 'B' }, source })
    const result = store.update({ id: draft.id, baseVersion: 1, fields: { name: 'Mine' } })
    expect(result).toMatchObject({ ok: false, reason: 'conflict', draft: { name: 'B' } })
  })

  it('undoes one step and closes drafts on create', () => {
    const store = makeStore()
    const draft = store.queue({ projectId: 7, fields: { name: 'A', dueOn: 5 }, source })
    store.update({ id: draft.id, baseVersion: 1, fields: { name: 'B', dueOn: null } })
    const undone = store.undo(draft.id)
    expect(undone).toMatchObject({ ok: true, value: { name: 'A', dueOn: 5, canUndo: false } })
    expect(store.markCreated(draft.id, 99)).toMatchObject({
      ok: true,
      value: { status: 'created', createdTaskId: 99, number: null }
    })
    expect(store.list()).toHaveLength(0)
    expect(store.list('all')).toHaveLength(1)
    expect(store.discard(draft.id)).toMatchObject({ ok: false, reason: 'gone' })
  })

  it('survives a reload', () => {
    makeStore().queue({ projectId: 7, fields: { name: 'Kept', labelNames: ['QA'] }, source })
    expect(makeStore().list()[0]).toMatchObject({ name: 'Kept', labelNames: ['QA'], number: 1 })
  })

  it('rejects files from a bot whose Bots server sends no folders', () => {
    const store = makeStore()
    const bot = { kind: 'bot' as const, botId: 'b', botName: 'Bob', threadId: 't' }
    expect(() =>
      store.queue({ projectId: 7, fields: { name: 'A' }, source: bot, attachments: ['/x.png'] })
    ).toThrow(/update Muster/)
  })
})
