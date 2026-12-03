import { describe, expect, it } from 'vitest'
import {
  buildRequestTree,
  moveRequestFolderPath,
  normalizeRequestFolder,
  orderBetween
} from './request-folders'
import type { SavedRequest } from './requests-types'

function request(id: string, name: string, folder?: string, order?: number): SavedRequest {
  return {
    id,
    projectId: 'p',
    name,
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

describe('request folders', () => {
  it('normalizes paths', () => {
    expect(normalizeRequestFolder(' Red61 / Events/ ')).toBe('Red61/Events')
    expect(normalizeRequestFolder(undefined)).toBe('')
  })

  it('builds a tree with implied parents, ordered then named', () => {
    const tree = buildRequestTree(
      [
        request('a', 'Zeta', 'Red61/Events'),
        request('b', 'Alpha', 'Red61/Events'),
        request('c', 'First', 'Red61/Events', 1),
        request('d', 'Top')
      ],
      [{ id: 'f1', projectId: 'p', path: 'Empty', order: 0 }]
    )
    expect(tree.requests.map((r) => r.id)).toEqual(['d'])
    expect(tree.folders.map((f) => f.path)).toEqual(['Empty', 'Red61'])
    const events = tree.folders[1].folders[0]
    expect(events.path).toBe('Red61/Events')
    expect(events.requests.map((r) => r.name)).toEqual(['First', 'Alpha', 'Zeta'])
  })

  it('moves nested paths and finds midpoints', () => {
    expect(moveRequestFolderPath('A/B/C', 'A/B', 'X')).toBe('X/C')
    expect(moveRequestFolderPath('A/BC', 'A/B', 'X')).toBe('A/BC')
    expect(orderBetween(1, 2)).toBe(1.5)
    expect(orderBetween(undefined, 2)).toBe(1)
    expect(orderBetween(3, undefined)).toBe(4)
  })
})
