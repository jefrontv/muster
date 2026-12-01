import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createTaskDraftStore } from './task-draft-store'
import { runTaskDraftToolOp, type TaskDraftToolDeps } from './task-draft-tool-ops'

vi.mock('../ipc/activecollab-operation-context', () => ({ acClient: vi.fn(), guard: vi.fn() }))

const source = { kind: 'agent' as const, agent: 'codex', cwd: '/repo' }
let dir: string
let deps: TaskDraftToolDeps

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'task-draft-ops-'))
  deps = {
    store: createTaskDraftStore({ dataDir: dir, downloadsDir: dir }),
    findTaskList: vi.fn(async (_projectId: number, name: string) =>
      name.toLowerCase() === 'design' ? { id: 41 } : { names: ['Design', 'Build'] }
    )
  }
})

afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
})

describe('task draft tool ops', () => {
  it('queues with a list name, dates and labels', async () => {
    const result = (await runTaskDraftToolOp(
      deps,
      'queue_task',
      {
        project_id: 1547,
        name: 'Hero spacing',
        task_list: 'Design',
        labels: ['DESIGN'],
        due_on: '2026-12-05',
        assignee_id: 12
      },
      source
    )) as Record<string, unknown>
    expect(result).toMatchObject({
      number: 1,
      task_list_id: 41,
      due_on: '2026-12-05',
      labels: ['DESIGN'],
      assignee_id: 12
    })
    expect(String(result.message)).toMatch(/cannot create it/)
  })

  it('names the lists when the given one does not exist', async () => {
    await expect(
      runTaskDraftToolOp(
        deps,
        'queue_task',
        { project_id: 1, name: 'A', task_list: 'Nope' },
        source
      )
    ).rejects.toThrow('Lists in this project: Design, Build')
  })

  it('turns bad arguments into TypeErrors', async () => {
    await expect(runTaskDraftToolOp(deps, 'queue_task', { project_id: 1 }, source)).rejects.toThrow(
      TypeError
    )
    await expect(
      runTaskDraftToolOp(deps, 'queue_task', { project_id: 1, name: 'A', due_on: '5/12' }, source)
    ).rejects.toThrow('due_on must be YYYY-MM-DD')
    await expect(
      runTaskDraftToolOp(deps, 'amend_task', { draft: '9', name: 'B' }, source)
    ).rejects.toThrow(TypeError)
  })

  it('amends only the fields given and lists by project', async () => {
    await runTaskDraftToolOp(
      deps,
      'queue_task',
      { project_id: 1, name: 'A', labels: ['X'] },
      source
    )
    await runTaskDraftToolOp(deps, 'queue_task', { project_id: 2, name: 'B' }, source)
    const amended = (await runTaskDraftToolOp(
      deps,
      'amend_task',
      { draft: '#1', due_on: null, note: 'no date' },
      source
    )) as Record<string, unknown>
    expect(amended).toMatchObject({ name: 'A', labels: ['X'], due_on: null, version: 2 })
    const listed = (await runTaskDraftToolOp(deps, 'list_tasks', { project_id: 2 }, source)) as {
      drafts: { name: string }[]
    }
    expect(listed.drafts.map((d) => d.name)).toEqual(['B'])
  })

  it('keeps a bot to its own drafts', async () => {
    const bot = (botId: string) => ({ kind: 'bot', botId, botName: botId, threadId: 't' }) as const
    await runTaskDraftToolOp(deps, 'queue_task', { project_id: 1, name: 'Agent' }, source)
    await runTaskDraftToolOp(deps, 'queue_task', { project_id: 1, name: 'Bob' }, bot('bob'))
    const names = async (who: Parameters<typeof runTaskDraftToolOp>[3]) =>
      (
        (await runTaskDraftToolOp(deps, 'list_tasks', {}, who)) as { drafts: { name: string }[] }
      ).drafts.map((d) => d.name)
    expect(await names(bot('bob'))).toEqual(['Bob'])
    expect(await names(bot('ann'))).toEqual([])
    expect(await names(source)).toEqual(['Agent', 'Bob'])
    await expect(
      runTaskDraftToolOp(deps, 'amend_task', { draft: '1', name: 'Mine' }, bot('bob'))
    ).rejects.toThrow(TypeError)
    await expect(
      runTaskDraftToolOp(deps, 'amend_task', { draft: '2', name: 'Bob 2' }, bot('bob'))
    ).resolves.toMatchObject({ name: 'Bob 2' })
  })
})
