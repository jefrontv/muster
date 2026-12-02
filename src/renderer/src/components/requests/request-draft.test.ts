import { describe, expect, it } from 'vitest'
import type { SavedRequest } from '../../../../shared/requests-types'
import {
  draftFromSaved,
  draftParts,
  isDraftDirty,
  newRequestDraft,
  requestDisplayName,
  savedRequestInput,
  withQueryParams,
  withUrlText
} from './request-draft'

const saved: SavedRequest = {
  id: 'r1',
  projectId: 'repo:a',
  name: 'Users',
  method: 'GET',
  url: '{{baseUrl}}/users?page=1',
  headers: [],
  queryParams: [{ name: 'off', value: '1', enabled: false }],
  body: { kind: 'none' },
  createdAt: 1,
  updatedAt: 2
}

describe('request drafts', () => {
  it('loads a saved request with its query in the bar and every row in Params', () => {
    const draft = draftFromSaved(saved)
    expect(draft.urlText).toBe('{{baseUrl}}/users?page=1')
    expect(draft.queryParams).toEqual([
      { name: 'page', value: '1', enabled: true },
      { name: 'off', value: '1', enabled: false }
    ])
    expect(draftParts(draft).url).toBe('{{baseUrl}}/users')
    expect(isDraftDirty(draft, saved)).toBe(false)
  })

  it('keeps the bar and Params in step both ways', () => {
    const typed = withUrlText(draftFromSaved(saved), 'https://a.test/x?q=1&r')
    expect(typed.queryParams.map((p) => p.name)).toEqual(['q', 'r', 'off'])
    const toggled = withQueryParams(typed, [
      { name: 'q', value: '1', enabled: false },
      { name: 'r', value: '', enabled: true }
    ])
    expect(toggled.urlText).toBe('https://a.test/x?r')
    expect(isDraftDirty(toggled, saved)).toBe(true)
  })

  it('names unnamed requests after the method and path', () => {
    expect(
      requestDisplayName({ name: '', method: 'POST', urlText: 'https://a.test/api/x?y=1' })
    ).toBe('POST /api/x')
    expect(requestDisplayName({ name: '', method: 'GET', urlText: '{{baseUrl}}' })).toBe(
      'GET {{baseUrl}}'
    )
    expect(requestDisplayName({ name: ' Mine ', method: 'GET', urlText: '' })).toBe('Mine')
  })

  it('builds the record to save, keeping id and createdAt of an existing one', () => {
    const draft = withUrlText(newRequestDraft(), 'https://a.test/x?q=1')
    expect(savedRequestInput(draft, 'repo:a', null, 9)).toEqual({
      projectId: 'repo:a',
      name: 'GET /x',
      method: 'GET',
      url: 'https://a.test/x',
      headers: [],
      queryParams: [{ name: 'q', value: '1', enabled: true }],
      body: { kind: 'none' },
      createdAt: 9,
      updatedAt: 9
    })
    expect(savedRequestInput(draft, 'repo:a', saved, 9)).toMatchObject({ id: 'r1', createdAt: 1 })
    expect(isDraftDirty(newRequestDraft(), null)).toBe(false)
  })
})
