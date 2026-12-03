// Agent ops that save many requests at once without opening tabs: save_requests and import_http_file.
import {
  parseAgentRequestDraft,
  ProjectToolAgentInputError,
  optionalText,
  requireRecordId
} from '../../shared/project-tool-agent-input'
import { parseAgentCaptures, parseAgentFolder } from '../../shared/project-tool-request-extras'
import { parseHttpFile, planHttpImport } from '../../shared/request-http-import'
import { normalizeRequestFolder, requestFolderName } from '../../shared/request-folders'
import type { SavedRequest } from '../../shared/requests-types'
import type { AgentArgs, AgentContext } from './project-tool-agent-context'
import { findEnvironment } from './project-tool-request-ops'
import { findRequestByName, requestRecord } from './project-tool-request-records'

const MAX_SAVED = 50
const MAX_HTTP_TEXT = 1_000_000

function fail(message: string): never {
  throw new ProjectToolAgentInputError(message)
}

function atIndex<T>(index: number, read: () => T): T {
  try {
    return read()
  } catch (error) {
    if (error instanceof ProjectToolAgentInputError) {
      throw new ProjectToolAgentInputError(`requests[${index}]: ${error.message}`)
    }
    throw error
  }
}

function existingById(ctx: AgentContext, row: AgentArgs): SavedRequest | null {
  if (row.request_id === undefined || row.request_id === null || row.request_id === '') {
    return null
  }
  const id = requireRecordId(row, 'request_id')
  return ctx.deps.data.get(ctx.projectId, 'requests', id) ?? fail(`No saved request ${id}.`)
}

/** Upserts by request_id, else by name within the folder. Everything is checked before anything is written. */
export function saveRequests(ctx: AgentContext, args: AgentArgs): unknown {
  const rows = args.requests
  if (!Array.isArray(rows) || rows.length === 0 || rows.length > MAX_SAVED) {
    return fail(`'requests' must be a list of 1 to ${MAX_SAVED} requests.`)
  }
  const sharedFolder = parseAgentFolder(args)
  const requests = ctx.deps.data.list(ctx.projectId, 'requests')
  const planned = rows.map((entry, index) =>
    atIndex(index, () => {
      const row = (entry ?? {}) as AgentArgs
      const folder = parseAgentFolder(row) ?? sharedFolder
      const byId = existingById(ctx, row)
      const fresh = byId ? null : parseAgentRequestDraft(row)
      const existing = byId ?? findRequestByName(requests, fresh?.name ?? '', folder ?? '')
      const draft = existing
        ? parseAgentRequestDraft(row, existing)
        : (fresh ?? parseAgentRequestDraft(row))
      return { draft, existing, folder, captures: parseAgentCaptures(row) }
    })
  )
  const known = [...requests]
  const saved = planned.map(({ draft, existing, folder, captures }) => {
    const record = ctx.deps.data.save(
      ctx.projectId,
      'requests',
      requestRecord(ctx, draft, existing, { folder, captures }, known)
    )
    known.push(record)
    return {
      request_id: record.id,
      name: record.name,
      ...(record.folder ? { folder: record.folder } : {}),
      ...(existing ? { updated: true } : { created: true })
    }
  })
  return { saved }
}

/** Imports a .http file's text (read by the MCP tool or CLI) into a folder; file variables fill an environment's gaps. */
export function importHttpFile(ctx: AgentContext, args: AgentArgs): unknown {
  const text = typeof args.http_text === 'string' ? args.http_text : ''
  if (!text.trim() || text.length > MAX_HTTP_TEXT) {
    return fail('The .http file is empty or over 1 MB.')
  }
  const parsed = parseHttpFile(text)
  if (parsed.requests.length === 0) {
    return fail('No requests found in the .http file.')
  }
  const folder = normalizeRequestFolder(parseAgentFolder(args) ?? '')
  const existing = ctx.deps.data.list(ctx.projectId, 'requests')
  const records = planHttpImport(parsed.requests, existing, {
    projectId: ctx.projectId,
    folder,
    now: ctx.now
  })
  const saved = records.map((record) => ctx.deps.data.save(ctx.projectId, 'requests', record))
  const updated = records.filter((record) => record.id).length
  return {
    imported: saved.length - updated,
    updated,
    ...(parsed.skipped > 0 ? { skipped_blocks: parsed.skipped } : {}),
    folder: folder || '(top level)',
    requests: saved.map((request) => ({
      request_id: request.id,
      name: request.name,
      method: request.method,
      url: request.url
    })),
    ...importVariables(ctx, args, parsed.variables, folder)
  }
}

function importVariables(
  ctx: AgentContext,
  args: AgentArgs,
  variables: Record<string, string>,
  folder: string
): Record<string, unknown> {
  const names = Object.keys(variables)
  if (names.length === 0) {
    return {}
  }
  const name =
    optionalText(args, 'environment', 80) || (folder ? requestFolderName(folder) : 'Imported')
  const environment = findEnvironment(ctx, name)
  const current = environment?.variables ?? {}
  // Why: a file's @variables only fill gaps; values already set in Muster win.
  const added = names.filter((variable) => !Object.hasOwn(current, variable))
  if (added.length > 0 || !environment) {
    ctx.deps.data.save(ctx.projectId, 'request-environments', {
      ...(environment ?? { projectId: ctx.projectId, name, secretNames: [] }),
      variables: { ...variables, ...current }
    })
  }
  return { environment: { name: environment?.name ?? name, variables_added: added } }
}
