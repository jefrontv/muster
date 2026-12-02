// `muster request open|send`: the CLI twin of the open_request MCP tool.
import { parseAgentRequestDraft } from '../../main/project-tool-data/project-tool-agent-input'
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
    const draft = asCliInput(() => parseAgentRequestDraft(args))
    const response = await callProjectTool(ctx, 'open_request', args)
    const httpPath = getOptionalStringFlag(ctx.flags, 'save-http')
    const result = httpPath
      ? { ...response.result, http_file: asCliInput(() => writeHttpFile(ctx.cwd, httpPath, draft)) }
      : response.result
    printResult({ ...response, result }, ctx.json, formatRequestResult)
  }
}

export const REQUEST_HANDLERS: Record<string, CommandHandler> = {
  'request open': requestHandler(false),
  'request send': requestHandler(true)
}
