// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { TaskDraft } from '../../../../shared/task-draft-types'
import { createAllTaskDrafts } from './task-draft-bulk-create'

const custom = vi.hoisted(() => vi.fn())
vi.mock('sonner', () => ({ toast: { custom } }))

const drafts = ['A', 'B', 'C'].map((name, i) => ({ id: `task-draft-${i}`, name }) as TaskDraft)

type Element = { props: { eyebrow: string; title: string } }
const toastText = (): string[] =>
  custom.mock.calls.map(([render]) => {
    const element = (render as (id: string) => Element)('t')
    return `${element.props.eyebrow} | ${element.props.title}`
  })

afterEach(() => {
  custom.mockClear()
})

describe('createAllTaskDrafts', () => {
  it('creates one task at a time, waiting for each answer', async () => {
    const answers: ((value: unknown) => void)[] = []
    const create = vi.fn(() => new Promise((resolve) => answers.push(resolve)))
    ;(window as unknown as { api: unknown }).api = { taskDrafts: { create } }
    const done = createAllTaskDrafts(drafts)
    await vi.waitFor(() => expect(create).toHaveBeenCalledTimes(1))
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(create).toHaveBeenCalledTimes(1)
    answers[0]!({ ok: true, value: {} })
    await vi.waitFor(() => expect(create).toHaveBeenCalledTimes(2))
    answers[1]!({ ok: true, value: {} })
    await vi.waitFor(() => expect(create).toHaveBeenCalledTimes(3))
    answers[2]!({ ok: true, value: {} })
    await done
    expect((create.mock.calls as unknown as [{ id: string }][]).map(([arg]) => arg.id)).toEqual(
      drafts.map((d) => d.id)
    )
    expect(toastText()).toEqual([
      'Creating 1 of 3 tasks... | A',
      'Creating 2 of 3 tasks... | B',
      'Creating 3 of 3 tasks... | C',
      'All tasks created | Created 3 tasks'
    ])
    expect(
      new Set(custom.mock.calls.map(([, options]) => (options as { id: string }).id)).size
    ).toBe(1)
  })

  it('stops when ActiveCollab is unreachable and says how far it got', async () => {
    const create = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, value: {} })
      .mockResolvedValueOnce({ ok: false, reason: 'unavailable', message: 'Offline' })
    ;(window as unknown as { api: unknown }).api = { taskDrafts: { create } }
    await createAllTaskDrafts(drafts)
    expect(create).toHaveBeenCalledTimes(2)
    expect(toastText().at(-1)).toBe('Created 1 of 3 tasks | B')
  })
})
