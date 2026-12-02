// Keeps the URL bar and the Params table in step: the bar shows the query, the table edits it.
import type { RequestQueryParam } from './requests-types'

/** Splits at the first "?"; names and values stay as typed so the bar never rewrites under the cursor. */
export function splitRequestUrl(text: string): { base: string; params: RequestQueryParam[] } {
  const index = text.indexOf('?')
  if (index === -1) {
    return { base: text, params: [] }
  }
  const query = text.slice(index + 1)
  const params = query
    .split('&')
    .filter((part) => part.length > 0)
    .map((part) => {
      const eq = part.indexOf('=')
      return eq === -1
        ? { name: part, value: '', enabled: true }
        : { name: part.slice(0, eq), value: part.slice(eq + 1), enabled: true }
    })
  return { base: text.slice(0, index), params }
}

/** Appends enabled params, keeping any query the base already carries. */
export function composeRequestUrl(base: string, params: readonly RequestQueryParam[]): string {
  const query = params
    .filter((param) => param.enabled && param.name.length > 0)
    .map((param) => (param.value.length > 0 ? `${param.name}=${param.value}` : param.name))
    .join('&')
  if (!query) {
    return base
  }
  if (!base.includes('?')) {
    return `${base}?${query}`
  }
  return base.endsWith('?') || base.endsWith('&') ? `${base}${query}` : `${base}&${query}`
}

/** The table after the bar was edited: parsed params first, rows the user switched off kept after. */
export function mergeParsedQueryParams(
  parsed: readonly RequestQueryParam[],
  existing: readonly RequestQueryParam[]
): RequestQueryParam[] {
  return [...parsed, ...existing.filter((param) => !param.enabled)]
}
