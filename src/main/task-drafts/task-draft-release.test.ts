import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { QueuedCommentDraft } from '../../shared/comment-draft-release'

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  store: { get: vi.fn(), attachmentBytes: vi.fn(), markCreated: vi.fn() }
}))
vi.mock('./task-drafts', () => ({ taskDrafts: () => mocks.store }))
vi.mock('../ipc/activecollab-task-write-operations', () => ({ acCreateTask: mocks.create }))
vi.mock('../activecollab/draft-attachment-upload', () => ({
  uploadDraftFiles: async () => ({ ok: true, codes: [] })
}))

const { releaseTaskEntry } = await import('./task-draft-release')

const entry = { draftId: 'd1', version: 1 } as QueuedCommentDraft
const network = { ok: false, kind: 'network', error: 'fetch failed', status: 0 }

beforeEach(() => {
  vi.resetAllMocks()
  mocks.store.get.mockReturnValue({ id: 'd1', status: 'waiting', version: 1, attachments: [] })
})

describe('releaseTaskEntry', () => {
  it('never retries a create that got no answer', async () => {
    mocks.create.mockResolvedValue(network)
    expect(await releaseTaskEntry(entry)).toMatchObject({
      status: 'failed',
      failure: { reason: 'error', message: expect.stringContaining('may have been created') }
    })
    expect(mocks.create).toHaveBeenCalledTimes(1)
  })

  it('retries a create that was never sent', async () => {
    mocks.create.mockResolvedValue({ ...network, neverSent: true })
    expect(await releaseTaskEntry(entry)).toEqual({ status: 'retry', reason: 'fetch failed' })
  })

  it('does not retry when the task exists but its draft could not be closed', async () => {
    mocks.create.mockResolvedValue({ ok: true, value: { id: 9, taskNumber: 3 } })
    mocks.store.markCreated.mockImplementation(() => {
      throw new Error('ENOSPC')
    })
    expect(await releaseTaskEntry(entry)).toMatchObject({
      status: 'failed',
      failure: { message: expect.stringContaining('was created') }
    })
  })
})
