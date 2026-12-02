import { describe, expect, it } from 'vitest'
import {
  parseAgentRequestDraft,
  parseLighthouseNoteTarget,
  parseLighthouseStart,
  requireRecordId
} from './project-tool-agent-input'

describe('parseAgentRequestDraft', () => {
  it('defaults to GET and names the request after its host and path', () => {
    expect(parseAgentRequestDraft({ url: 'https://api.example.com/users' })).toEqual({
      name: 'GET api.example.com/users',
      method: 'GET',
      url: 'https://api.example.com/users',
      headers: [],
      queryParams: [],
      body: { kind: 'none' }
    })
  })

  it('reads header and query maps or row lists, keeping {{variables}}', () => {
    const draft = parseAgentRequestDraft({
      method: 'patch',
      url: '{{baseUrl}}/items/1',
      headers: [{ name: 'X-Off', value: '1', enabled: false }],
      query: { page: 2 },
      body: { form: { title: 'A' } },
      name: 'Rename item'
    })
    expect(draft).toMatchObject({
      name: 'Rename item',
      method: 'PATCH',
      url: '{{baseUrl}}/items/1',
      headers: [{ name: 'X-Off', value: '1', enabled: false }],
      queryParams: [{ name: 'page', value: '2', enabled: true }],
      body: { kind: 'form', fields: [{ name: 'title', value: 'A', enabled: true }] }
    })
  })

  it('keeps json strings as written and defaults raw bodies to text/plain', () => {
    expect(
      parseAgentRequestDraft({ method: 'POST', url: 'http://x', body: { json: '{"a":{{id}}}' } })
        .body
    ).toEqual({
      kind: 'json',
      text: '{"a":{{id}}}'
    })
    expect(
      parseAgentRequestDraft({ method: 'PUT', url: 'http://x', body: { raw: 'hi' } }).body
    ).toEqual({
      kind: 'raw',
      contentType: 'text/plain',
      text: 'hi'
    })
  })

  it.each([
    [{ url: 'ftp://x' }, /must start with/],
    [{ method: 'FETCH', url: 'http://x' }, /'method' must be one of/],
    [{ url: 'http://x', body: { raw: 'x' } }, /GET request cannot carry a body/],
    [{ method: 'POST', url: 'http://x', body: { json: 1, raw: 'x' } }, /exactly one of/],
    [{ url: 'http://x', headers: { '': 'x' } }, /needs a name/],
    [{ url: 'http://x', headers: 'Accept: */*' }, /object of name to value/]
  ])('refuses %j', (args, message) => {
    expect(() => parseAgentRequestDraft(args)).toThrow(message)
  })
})

describe('parseLighthouseStart', () => {
  it('defaults to mobile and every category, and keeps category order', () => {
    expect(parseLighthouseStart({ url: 'https://example.com' })).toEqual({
      url: 'https://example.com/',
      device: 'mobile',
      categories: ['performance', 'accessibility', 'best-practices', 'seo']
    })
    expect(
      parseLighthouseStart({
        url: 'http://x.test/a',
        device: 'desktop',
        categories: 'seo, performance'
      }).categories
    ).toEqual(['performance', 'seo'])
  })

  it.each([
    [{ url: 'example.com' }, /full http/],
    [{ url: 'file:///etc/passwd' }, /full http/],
    [{ url: 'https://x.test', device: 'tablet' }, /'device'/],
    [{ url: 'https://x.test', categories: ['speed'] }, /Unknown categories: speed/]
  ])('refuses %j', (args, message) => {
    expect(() => parseLighthouseStart(args)).toThrow(message)
  })
})

describe('parseLighthouseNoteTarget', () => {
  it('reads run, audit and metric targets', () => {
    expect(parseLighthouseNoteTarget(undefined)).toEqual({ kind: 'run' })
    expect(parseLighthouseNoteTarget('audit:render-blocking-resources')).toEqual({
      kind: 'audit',
      auditId: 'render-blocking-resources'
    })
    expect(parseLighthouseNoteTarget('metric:cls')).toEqual({ kind: 'metric', metricId: 'cls' })
  })

  it('refuses unknown targets and metrics', () => {
    expect(() => parseLighthouseNoteTarget('metric:ttfb')).toThrow(/metric:/)
    expect(() => parseLighthouseNoteTarget('page')).toThrow(/'target'/)
  })
})

it('requires record ids in the store format', () => {
  expect(requireRecordId({ run_id: 'run_1-a' }, 'run_id')).toBe('run_1-a')
  expect(() => requireRecordId({ run_id: '../x' }, 'run_id')).toThrow(/run_id/)
})
