// {{name}} substitution for Requests environments.
import type { RequestBody, RequestHeader, RequestQueryParam } from './requests-types'

const VARIABLE = /\{\{\s*([A-Za-z0-9_.-]+)\s*\}\}/g

export type RequestVariableParts = {
  url: string
  headers: RequestHeader[]
  queryParams: RequestQueryParam[]
  body: RequestBody
}

/** Replaces known {{name}} placeholders; unknown ones stay so the user can see what is missing. */
export function substituteRequestVariables(
  text: string,
  variables: Readonly<Record<string, string>>
): string {
  return text.replace(VARIABLE, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(variables, name) ? variables[name] : match
  )
}

export function findRequestVariables(text: string): string[] {
  return Array.from(text.matchAll(VARIABLE), (match) => match[1])
}

function substituteRows<T extends { name: string; value: string }>(
  rows: readonly T[],
  variables: Readonly<Record<string, string>>
): T[] {
  return rows.map((row) => ({
    ...row,
    name: substituteRequestVariables(row.name, variables),
    value: substituteRequestVariables(row.value, variables)
  }))
}

function substituteBody(
  body: RequestBody,
  variables: Readonly<Record<string, string>>
): RequestBody {
  switch (body.kind) {
    case 'none':
      return body
    case 'json':
      return { kind: 'json', text: substituteRequestVariables(body.text, variables) }
    case 'raw':
      return {
        kind: 'raw',
        contentType: substituteRequestVariables(body.contentType, variables),
        text: substituteRequestVariables(body.text, variables)
      }
    case 'form':
      return { kind: 'form', fields: substituteRows(body.fields, variables) }
  }
}

export function applyRequestVariables<T extends RequestVariableParts>(
  request: T,
  variables: Readonly<Record<string, string>>
): T {
  return {
    ...request,
    url: substituteRequestVariables(request.url, variables),
    headers: substituteRows(request.headers, variables),
    queryParams: substituteRows(request.queryParams, variables),
    body: substituteBody(request.body, variables)
  }
}

function bodyTexts(body: RequestBody): string[] {
  switch (body.kind) {
    case 'none':
      return []
    case 'json':
      return [body.text]
    case 'raw':
      return [body.contentType, body.text]
    case 'form':
      return body.fields.filter((f) => f.enabled).flatMap((f) => [f.name, f.value])
  }
}

/** Every distinct variable an enabled part of the request uses, in first-use order. */
export function requestVariableNames(request: RequestVariableParts): string[] {
  const enabledRows = [...request.queryParams, ...request.headers].filter((row) => row.enabled)
  const texts = [
    request.url,
    ...enabledRows.flatMap((row) => [row.name, row.value]),
    ...bodyTexts(request.body)
  ]
  return [...new Set(texts.flatMap(findRequestVariables))]
}

export function unresolvedRequestVariables(
  request: RequestVariableParts,
  variables: Readonly<Record<string, string>>
): string[] {
  return requestVariableNames(request).filter(
    (name) => !Object.prototype.hasOwnProperty.call(variables, name)
  )
}
