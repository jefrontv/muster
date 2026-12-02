// Validates what an agent asks the Requests and Lighthouse tools to do; shared by MCP, CLI and the app.
import {
  HTTP_METHODS,
  type HttpMethod,
  type RequestBody,
  type RequestHeader
} from '../../shared/requests-types'
import {
  LIGHTHOUSE_CATEGORIES,
  type LighthouseCategory,
  type LighthouseDevice,
  type LighthouseMetricId,
  type LighthouseNoteTarget
} from '../../shared/lighthouse-types'

export class ProjectToolAgentInputError extends Error {}

type Args = Record<string, unknown>

export type AgentRequestDraft = {
  name: string
  method: HttpMethod
  url: string
  headers: RequestHeader[]
  queryParams: RequestHeader[]
  body: RequestBody
}

export type AgentLighthouseStart = {
  url: string
  name?: string
  device: LighthouseDevice
  categories: LighthouseCategory[]
}

const MAX_URL_CHARS = 8_192
const MAX_BODY_CHARS = 256 * 1024
const MAX_MARKDOWN_CHARS = 64 * 1024
const MAX_ROWS = 100
const MAX_CELL_CHARS = 8_192
const RECORD_ID = /^[A-Za-z0-9_-]{1,128}$/
const METRIC_IDS: readonly LighthouseMetricId[] = ['lcp', 'cls', 'tbt', 'inp', 'fcp', 'si']

function fail(message: string): never {
  throw new ProjectToolAgentInputError(message)
}

export function optionalText(args: Args, key: string, max = 200): string {
  const value = args[key]
  if (value === undefined || value === null) {
    return ''
  }
  if (typeof value !== 'string') {
    fail(`'${key}' must be a string.`)
  }
  if (value.length > max) {
    fail(`'${key}' exceeds ${max} characters.`)
  }
  return value.trim()
}

export function requireRecordId(args: Args, key: string): string {
  const value = optionalText(args, key)
  if (!RECORD_ID.test(value)) {
    fail(`'${key}' is required (letters, digits, - and _).`)
  }
  return value
}

export function requireMarkdown(args: Args, key = 'markdown'): string {
  const value = optionalText(args, key, MAX_MARKDOWN_CHARS)
  if (!value) {
    fail(`'${key}' is required.`)
  }
  return value
}

/** Booleans arrive as "true"/"false" from some models and from CLI flags. */
export function readFlag(args: Args, key: string): boolean {
  const value = args[key]
  if (value === undefined || value === null) {
    return false
  }
  if (typeof value === 'boolean') {
    return value
  }
  if (value === 'true' || value === 'false') {
    return value === 'true'
  }
  return fail(`'${key}' must be a boolean.`)
}

function cell(value: unknown, label: string): string {
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value)
  }
  if (typeof value !== 'string') {
    fail(`${label} must be a string.`)
  }
  if (value.length > MAX_CELL_CHARS) {
    fail(`${label} exceeds ${MAX_CELL_CHARS} characters.`)
  }
  return value
}

/** A {name: value} map or a [{name, value, enabled?}] list. */
export function parseRows(value: unknown, key: string): RequestHeader[] {
  if (value === undefined || value === null) {
    return []
  }
  if (typeof value !== 'object') {
    fail(`'${key}' must be an object of name to value.`)
  }
  const rows: RequestHeader[] = Array.isArray(value)
    ? value.map((row, index) => {
        if (!row || typeof row !== 'object' || Array.isArray(row)) {
          fail(`'${key}[${index}]' must be {name, value}.`)
        }
        const entry = row as Args
        return {
          name: cell(entry.name, `'${key}[${index}].name'`).trim(),
          value: cell(entry.value ?? '', `'${key}[${index}].value'`),
          enabled: entry.enabled !== false
        }
      })
    : Object.entries(value as Args).map(([name, entry]) => ({
        name: name.trim(),
        value: cell(entry ?? '', `'${key}.${name}'`),
        enabled: true
      }))
  if (rows.length > MAX_ROWS) {
    fail(`'${key}' may hold at most ${MAX_ROWS} entries.`)
  }
  if (rows.some((row) => !row.name)) {
    fail(`Every '${key}' entry needs a name.`)
  }
  return rows
}

function bodyText(value: string, label: string): string {
  if (value.length > MAX_BODY_CHARS) {
    fail(`${label} exceeds ${MAX_BODY_CHARS} characters.`)
  }
  return value
}

function parseBody(value: unknown): RequestBody {
  if (value === undefined || value === null) {
    return { kind: 'none' }
  }
  if (typeof value !== 'object' || Array.isArray(value)) {
    fail("'body' must be an object: {json}, {form} or {raw, content_type}.")
  }
  const body = value as Args
  const extra = Object.keys(body).filter(
    (key) => !['json', 'form', 'raw', 'content_type'].includes(key)
  )
  const kinds = ['json', 'form', 'raw'].filter((key) => body[key] !== undefined)
  if (extra.length > 0 || kinds.length !== 1) {
    fail("'body' takes exactly one of json, form or raw (plus content_type with raw).")
  }
  if (body.json !== undefined) {
    // A string is kept as written so {{variables}} inside it survive.
    const text = typeof body.json === 'string' ? body.json : JSON.stringify(body.json, null, 2)
    return { kind: 'json', text: bodyText(text, "'body.json'") }
  }
  if (body.form !== undefined) {
    return { kind: 'form', fields: parseRows(body.form, 'body.form') }
  }
  const contentType = optionalText(body, 'content_type') || 'text/plain'
  return { kind: 'raw', contentType, text: bodyText(cell(body.raw, "'body.raw'"), "'body.raw'") }
}

function requestUrl(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) {
    fail("'url' is required.")
  }
  const url = value.trim()
  if (url.length > MAX_URL_CHARS) {
    fail(`'url' exceeds ${MAX_URL_CHARS} characters.`)
  }
  // A leading {{baseUrl}} is filled in from the tab's environment.
  if (!/^https?:\/\//i.test(url) && !/^\{\{[^}]+\}\}/.test(url)) {
    fail("'url' must start with http://, https:// or a {{variable}}.")
  }
  return url
}

function defaultRequestName(method: HttpMethod, url: string): string {
  let path = url
  try {
    const parsed = new URL(url)
    path = `${parsed.host}${parsed.pathname === '/' ? '' : parsed.pathname}`
  } catch {
    // Placeholder URLs are not parseable; the raw text is still a fine label.
  }
  return `${method} ${path}`.slice(0, 120)
}

/** With `base` (an update), fields the agent leaves out keep their saved values. */
export function parseAgentRequestDraft(args: Args, base?: AgentRequestDraft): AgentRequestDraft {
  const keep = (key: string): boolean => base !== undefined && args[key] === undefined
  const method = (optionalText(args, 'method') || base?.method || 'GET').toUpperCase() as HttpMethod
  if (!HTTP_METHODS.includes(method)) {
    fail(`'method' must be one of ${HTTP_METHODS.join(', ')}.`)
  }
  const url = base && keep('url') ? base.url : requestUrl(args.url)
  const body = base && keep('body') ? base.body : parseBody(args.body)
  if ((method === 'GET' || method === 'HEAD') && body.kind !== 'none') {
    fail(`A ${method} request cannot carry a body.`)
  }
  return {
    name: optionalText(args, 'name', 120) || base?.name || defaultRequestName(method, url),
    method,
    url,
    headers: base && keep('headers') ? base.headers : parseRows(args.headers, 'headers'),
    queryParams: base && keep('query') ? base.queryParams : parseRows(args.query, 'query'),
    body
  }
}

export function listOrCsv(value: unknown, key: string): string[] {
  if (value === undefined || value === null || value === '') {
    return []
  }
  if (typeof value === 'string') {
    return value
      .split(',')
      .map((entry) => entry.trim())
      .filter(Boolean)
  }
  if (Array.isArray(value) && value.every((entry) => typeof entry === 'string')) {
    return value.map((entry) => entry.trim()).filter(Boolean)
  }
  return fail(`'${key}' must be a list of strings.`)
}

export function parseLighthouseStart(args: Args): AgentLighthouseStart {
  const raw = optionalText(args, 'url', MAX_URL_CHARS)
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return fail("'url' must be a full http:// or https:// URL.")
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    fail("'url' must be a full http:// or https:// URL.")
  }
  const device = optionalText(args, 'device') || 'mobile'
  if (device !== 'mobile' && device !== 'desktop') {
    fail("'device' must be 'mobile' or 'desktop'.")
  }
  const categories = listOrCsv(args.categories, 'categories')
  const unknown = categories.filter(
    (entry) => !(LIGHTHOUSE_CATEGORIES as readonly string[]).includes(entry)
  )
  if (unknown.length > 0) {
    fail(`Unknown categories: ${unknown.join(', ')}. Use ${LIGHTHOUSE_CATEGORIES.join(', ')}.`)
  }
  const name = optionalText(args, 'name', 80)
  return {
    url: url.toString(),
    ...(name ? { name } : {}),
    device,
    categories:
      categories.length > 0
        ? LIGHTHOUSE_CATEGORIES.filter((entry) => categories.includes(entry))
        : [...LIGHTHOUSE_CATEGORIES]
  }
}

/** 'run', 'audit:<id>' or 'metric:<lcp|cls|tbt|inp|fcp|si>'. */
export function parseLighthouseNoteTarget(value: unknown): LighthouseNoteTarget {
  const text = typeof value === 'string' ? value.trim() : ''
  if (text === 'run' || text === '') {
    return { kind: 'run' }
  }
  const [kind, ...rest] = text.split(':')
  const id = rest.join(':').trim()
  if (kind === 'audit' && id && id.length <= 200) {
    return { kind: 'audit', auditId: id }
  }
  if (kind === 'metric' && (METRIC_IDS as readonly string[]).includes(id)) {
    return { kind: 'metric', metricId: id as LighthouseMetricId }
  }
  return fail(`'target' must be run, audit:<audit id> or metric:<${METRIC_IDS.join('|')}>.`)
}

export function describeNoteTarget(target: LighthouseNoteTarget): string {
  if (target.kind === 'audit') {
    return `audit:${target.auditId}`
  }
  return target.kind === 'metric' ? `metric:${target.metricId}` : 'run'
}
