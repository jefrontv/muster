import { beforeEach, describe, expect, it, vi } from 'vitest'

const { handlers, createPage, trackMock } = vi.hoisted(() => ({
  handlers: new Map<string, (...args: unknown[]) => unknown>(),
  createPage: vi.fn(() => ({ meta: { id: 'p1' } })),
  trackMock: vi.fn()
}))

vi.mock('electron', () => ({
  ipcMain: {
    removeHandler: vi.fn(),
    handle: (channel: string, handler: (...args: unknown[]) => unknown) =>
      handlers.set(channel, handler)
  }
}))
vi.mock('../project-pages/project-pages', () => ({
  projectPages: () => ({ createPage, onChanged: () => () => {} }),
  projectPagesSearch: vi.fn()
}))
vi.mock('./project-pages-databases', () => ({ registerProjectPagesDatabaseHandlers: vi.fn() }))
vi.mock('./project-pages-diagrams', () => ({ registerProjectPagesDiagramHandlers: vi.fn() }))
vi.mock('./project-pages-transfer', () => ({ registerProjectPagesTransferHandlers: vi.fn() }))
vi.mock('./project-pages-attachments', () => ({ registerProjectPagesAttachmentHandlers: vi.fn() }))
vi.mock('./project-pages-comments', () => ({ registerProjectPagesCommentHandlers: vi.fn() }))
vi.mock('./ui', () => ({ sendToTrustedUIRenderer: vi.fn() }))
vi.mock('../telemetry/client', () => ({ track: trackMock }))

import { registerProjectPagesHandlers } from './project-pages'

function create(input: Record<string, unknown>): unknown {
  return handlers.get('projectPages:create')?.({}, 'repo:r1', input)
}

describe('page_created', () => {
  beforeEach(() => {
    handlers.clear()
    trackMock.mockReset()
    registerProjectPagesHandlers()
  })

  it('reports the final kind once, at create time', () => {
    create({ parentId: null })
    create({ parentId: null, folder: true })
    create({ parentId: null, diagram: true })
    expect(trackMock.mock.calls).toEqual([
      ['page_created', { kind: 'page' }],
      ['page_created', { kind: 'folder' }],
      ['page_created', { kind: 'diagram' }]
    ])
  })

  it('stays quiet when the create fails', () => {
    createPage.mockImplementationOnce(() => {
      throw new Error('disk full')
    })
    expect(create({ parentId: null })).toMatchObject({ ok: false })
    expect(trackMock).not.toHaveBeenCalled()
  })
})
