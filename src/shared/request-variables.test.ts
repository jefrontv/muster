import { describe, expect, it } from 'vitest'
import {
  applyRequestVariables,
  requestVariableNames,
  substituteRequestVariables,
  unresolvedRequestVariables
} from './request-variables'

const vars = { baseUrl: 'https://api.test', token: 'abc', 'user.id': '7' }

describe('substituteRequestVariables', () => {
  it('replaces known names, tolerating inner spaces', () => {
    expect(substituteRequestVariables('{{baseUrl}}/u/{{ user.id }}', vars)).toBe(
      'https://api.test/u/7'
    )
  })

  it('leaves unknown names in place', () => {
    expect(substituteRequestVariables('{{missing}} and {{token}}', vars)).toBe(
      '{{missing}} and abc'
    )
  })

  it('does not read inherited object keys', () => {
    expect(substituteRequestVariables('{{constructor}}', vars)).toBe('{{constructor}}')
  })
})

describe('applyRequestVariables', () => {
  it('substitutes url, rows and every body kind', () => {
    const base = {
      url: '{{baseUrl}}/x',
      headers: [{ name: 'Authorization', value: 'Bearer {{token}}', enabled: true }],
      queryParams: [{ name: 'id', value: '{{user.id}}', enabled: false }]
    }
    const json = applyRequestVariables(
      { ...base, body: { kind: 'json', text: '{"t":"{{token}}"}' } },
      vars
    )
    expect(json.url).toBe('https://api.test/x')
    expect(json.headers[0].value).toBe('Bearer abc')
    expect(json.queryParams[0]).toEqual({ name: 'id', value: '7', enabled: false })
    expect(json.body).toEqual({ kind: 'json', text: '{"t":"abc"}' })
    const raw = applyRequestVariables(
      { ...base, body: { kind: 'raw', contentType: 'text/{{token}}', text: '{{token}}' } },
      vars
    )
    expect(raw.body).toEqual({ kind: 'raw', contentType: 'text/abc', text: 'abc' })
    const form = applyRequestVariables(
      {
        ...base,
        body: { kind: 'form', fields: [{ name: 'a', value: '{{token}}', enabled: true }] }
      },
      vars
    )
    expect(form.body).toEqual({
      kind: 'form',
      fields: [{ name: 'a', value: 'abc', enabled: true }]
    })
  })
})

describe('requestVariableNames', () => {
  it('lists enabled uses once, in order, and reports unresolved ones', () => {
    const request = {
      url: '{{baseUrl}}/{{path}}',
      headers: [
        { name: 'X', value: '{{token}}', enabled: true },
        { name: 'Y', value: '{{off}}', enabled: false }
      ],
      queryParams: [{ name: 'q', value: '{{baseUrl}}', enabled: true }],
      body: { kind: 'none' } as const
    }
    expect(requestVariableNames(request)).toEqual(['baseUrl', 'path', 'token'])
    expect(unresolvedRequestVariables(request, vars)).toEqual(['path'])
  })
})
