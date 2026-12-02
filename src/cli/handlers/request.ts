// `muster request open|send|list|env`: the CLI twins of the Requests MCP tools.
import {
  parseAgentRequestDraft,
  type AgentRequestDraft
} from '../../main/project-tool-data/project-tool-agent-input'
import { writeHttpFile } from '../../main/project-tool-data/project-tool-http-file'
import type { CommandHandler, HandlerContext } from '../dispatch'
import { getOptionalStringFlag } from '../flags'
import { printResult } from '../format'
import { asCliInput, callProjectTool, jsonFlag, type ProjectToolResult } from './project-tool-call'

function requestBody(ctx: HandlerContext): Record<string, unknown> | undefined {
  const json = jsonFlag(ctx, 'body-json')
  if (json !== undefined) {
    return { json }
  }
  const form = jsonFlag(ctx, 'body-form', true)
  if (form !== undefined) {
    return { form }
  }
  const raw = getOptionalStringFlag(ctx.flags, 'body-raw')
  if (raw === undefined) {
    return undefined
  }
  const contentType = getOptionalStringFlag(ctx.flags, 'content-type')
  return { raw, ...(contentType ? { content_type: contentType } : {}) }
}

function requestArgs(ctx: HandlerContext, send: boolean): Record<string, unknown> {
  const args: Record<string, unknown> = {
    method: getOptionalStringFlag(ctx.flags, 'method'),
    url: getOptionalStringFlag(ctx.flags, 'url'),
    headers: jsonFlag(ctx, 'headers', true),
    query: jsonFlag(ctx, 'query', true),
    body: requestBody(ctx),
    name: getOptionalStringFlag(ctx.flags, 'name'),
    request_id: getOptionalStringFlag(ctx.flags, 'request-id'),
    environment: getOptionalStringFlag(ctx.flags, 'environment'),
    send
  }
  return Object.fromEntries(Object.entries(args).filter(([, value]) => value !== undefined))
}

export function formatRequestResult(result: ProjectToolResult): string {
  const lines = [
    `request_id: ${String(result.request_id)}`,
    `${String(result.method)} ${String(result.url)}`,
    `tab: ${String(result.tab)}`
  ]
  if (typeof result.environment === 'string') {
    lines.push(`environment: ${result.environment}`)
  }
  if (Array.isArray(result.unresolved_variables)) {
    lines.push(`unresolved: ${result.unresolved_variables.join(', ')}`)
  }
  if (typeof result.http_file === 'string') {
    lines.push(`http_file: ${result.http_file}`)
  }
  if (typeof result.send_error === 'string') {
    lines.push(`send failed: ${result.send_error}`)
  }
  const response = result.response as Record<string, unknown> | undefined
  if (response) {
    lines.push(
      typeof response.error === 'string'
        ? `response: ${response.error}`
        : `response: ${String(response.status)} ${String(response.status_text)} (${String(response.time_ms)} ms, ${String(response.size_bytes)} bytes)`,
      '',
      String(response.body ?? '') + (response.body_truncated ? '\n…' : '')
    )
  }
  return lines.join('\n')
}

function requestHandler(send: boolean): CommandHandler {
  return async (ctx) => {
    const args = requestArgs(ctx, send)
    const requestId = typeof args.request_id === 'string' ? args.request_id : null
    // A new request is checked before the call; an update only names what changes.
    const draft = requestId ? null : asCliInput(() => parseAgentRequestDraft(args))
    const response = await callProjectTool(ctx, 'open_request', args)
    const httpPath = getOptionalStringFlag(ctx.flags, 'save-http')
    const savedDraft = async () =>
      draft ??
      parseAgentRequestDraft(
        (await callProjectTool(ctx, 'list_requests', { request_id: requestId })).result
      )
    const result = httpPath
      ? {
          ...response.result,
          http_file: writeHttpFileOrFail(ctx.cwd, httpPath, await savedDraft())
        }
      : response.result
    printResult({ ...response, result }, ctx.json, formatRequestResult)
  }
}

function writeHttpFileOrFail(cwd: string, path: string, draft: AgentRequestDraft): string {
  return asCliInput(() => writeHttpFile(cwd, path, draft))
}

export function formatRequestList(result: ProjectToolResult): string {
  if (typeof result.request_id === 'string') {
    return JSON.stringify(result, null, 2)
  }
  const rows = (key: string) =>
    (Array.isArray(result[key]) ? result[key] : []) as ProjectToolResult[]
  const lines = ['Saved requests:']
  for (const request of rows('requests')) {
    lines.push(
      `  ${String(request.request_id)}  ${String(request.method)} ${String(request.url)}  (${String(request.name)})`
    )
  }
  lines.push('', 'Environments:')
  for (const environment of rows('environments')) {
    lines.push(`  ${String(environment.name)}: ${JSON.stringify(environment.variables)}`)
  }
  lines.push('', 'Recent sends:')
  for (const entry of rows('history')) {
    lines.push(
      `  ${String(entry.status ?? entry.error ?? '-')}  ${String(entry.method)} ${String(entry.url)}`
    )
  }
  return lines.join('\n')
}

export const REQUEST_HANDLERS: Record<string, CommandHandler> = {
  'request open': requestHandler(false),
  'request send': requestHandler(true),
  'request list': async (ctx) => {
    const limit = getOptionalStringFlag(ctx.flags, 'limit')
    const args = Object.fromEntries(
      Object.entries({
        request_id: getOptionalStringFlag(ctx.flags, 'request-id'),
        limit: limit === undefined ? undefined : Number(limit)
      }).filter(([, value]) => value !== undefined)
    )
    printResult(await callProjectTool(ctx, 'list_requests', args), ctx.json, formatRequestList)
  },
  'request env': async (ctx) => {
    const args = Object.fromEntries(
      Object.entries({
        name: getOptionalStringFlag(ctx.flags, 'name'),
        variables: jsonFlag(ctx, 'set', true),
        secret_names: getOptionalStringFlag(ctx.flags, 'secret'),
        plain_names: getOptionalStringFlag(ctx.flags, 'not-secret'),
        remove: getOptionalStringFlag(ctx.flags, 'remove')
      }).filter(([, value]) => value !== undefined)
    )
    printResult(await callProjectTool(ctx, 'set_request_environment', args), ctx.json, (result) =>
      JSON.stringify(result, null, 2)
    )
  }
}
