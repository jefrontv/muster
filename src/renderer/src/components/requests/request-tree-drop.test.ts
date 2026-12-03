import { describe, expect, it } from 'vitest'
import { buildRequestTree } from '../../../../shared/request-folders'
import type { SavedRequest } from '../../../../shared/requests-types'
import { planTreeDrop } from './request-tree-drop'

function request(id: string, folder?: string, order?: number): SavedRequest {
  return {
    id,
    projectId: 'p',
    name: id,
    method: 'GET',
    url: 'https://x.test',
    headers: [],
    queryParams: [],
    body: { kind: 'none' },
    ...(folder ? { folder } : {}),
    ...(order === undefined ? {} : { order }),
    createdAt: 0,
    updatedAt: 0
  }
}

describe('planTreeDrop', () => {
  it('renumbers unordered siblings once, then moves with a midpoint', () => {
    const items = [request('a', 'F'), request('b', 'F'), request('c', 'F')]
    const tree = buildRequestTree(items, [])
    const move = planTreeDrop(
      tree,
      { kind: 'request', request: items[2] },
      { kind: 'request', request: items[0], position: 'before' }
    )
    expect(move?.requests.map((u) => [u.request.id, u.order])).toEqual([
      ['c', 0],
      ['a', 1],
      ['b', 2]
    ])
    const ordered = [request('a', 'F', 0), request('b', 'F', 1), request('c', 'F', 2)]
    const second = planTreeDrop(
      buildRequestTree(ordered, []),
      { kind: 'request', request: ordered[0] },
      { kind: 'request', request: ordered[1], position: 'after' }
    )
    expect(second?.requests).toEqual([{ request: ordered[0], folder: 'F', order: 1.5 }])
  })

  it('moves a request into a folder and a folder into another', () => {
    const items = [request('a'), request('b', 'Red61/Events')]
    const tree = buildRequestTree(items, [{ id: 'x', projectId: 'p', path: 'Other', order: 0 }])
    const into = planTreeDrop(
      tree,
      { kind: 'request', request: items[0] },
      { kind: 'folder', path: 'Red61/Events', position: 'into' }
    )
    expect(into?.requests.map((u) => [u.request.id, u.folder, u.order])).toEqual([
      ['b', 'Red61/Events', 0],
      ['a', 'Red61/Events', 1]
    ])
    const nested = planTreeDrop(
      tree,
      { kind: 'folder', path: 'Red61' },
      { kind: 'folder', path: 'Other', position: 'into' }
    )
    expect(nested?.folders).toEqual([{ from: 'Red61', to: 'Other/Red61', order: 0 }])
  })

  it('refuses to drop a folder inside itself', () => {
    const tree = buildRequestTree([request('b', 'A/B')], [])
    expect(
      planTreeDrop(
        tree,
        { kind: 'folder', path: 'A' },
        { kind: 'folder', path: 'A/B', position: 'into' }
      )
    ).toBeNull()
  })
})
