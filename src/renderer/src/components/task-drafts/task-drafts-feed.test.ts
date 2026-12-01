// @vitest-environment happy-dom
import { renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { TaskDraft } from '../../../../shared/task-draft-types'
import { resetTaskDraftsForTests, useTaskDrafts } from './task-drafts-feed'

const drafts = [
  { id: 'a', projectId: 1 },
  { id: 'b', projectId: 2 }
] as TaskDraft[]

afterEach(() => {
  resetTaskDraftsForTests()
})

describe('useTaskDrafts', () => {
  it('scopes to the bound project and reloads on change', async () => {
    let changed: () => void = () => {}
    const list = vi.fn().mockResolvedValue({ ok: true, value: drafts })
    ;(window as unknown as { api: unknown }).api = {
      taskDrafts: {
        list,
        onChanged: (cb: () => void) => {
          changed = cb
          return () => {}
        }
      }
    }
    const { result } = renderHook(() => useTaskDrafts(1))
    await waitFor(() => expect(result.current.loaded).toBe(true))
    expect(result.current.scoped.map((d) => d.id)).toEqual(['a'])
    expect(result.current.drafts).toHaveLength(2)
    list.mockResolvedValue({ ok: true, value: [drafts[1]] })
    changed()
    await waitFor(() => expect(result.current.drafts.map((d) => d.id)).toEqual(['b']))
  })

  it('loads empty in the web client, which has no task drafts API', async () => {
    ;(window as unknown as { api: unknown }).api = {}
    const { result } = renderHook(() => useTaskDrafts(null))
    await waitFor(() => expect(result.current.loaded).toBe(true))
    expect(result.current.drafts).toEqual([])
  })
})
