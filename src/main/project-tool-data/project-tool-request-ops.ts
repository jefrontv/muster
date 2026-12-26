// Agent ops for the Requests tab: open or update a saved request, list what the project has, set environments.
import { randomUUID } from 'node:crypto'
import {
  buildRequestMessage,
  contentTypesDiffer,
  requestContentTypeChoice
} from '../../shared/request-message'
import {
  hideSecretVariables,
  SECRET_VARIABLE_MASK,
  secretVariableNames,
  unreadableSecretsUsed
} from '../../shared/request-secret-variables'
import { applyRequestVariables, unresolvedRequestVariables } from '../../shared/request-variables'
import type {
  RequestBody,
  RequestEnvironment,
  RequestHistoryEntry,
  RequestSendResult,
  SavedRequest
} from '../../shared/requests-types'
import { tabStatus, type AgentArgs, type AgentContext } from './project-tool-agent-context'
import {
  parseAgentRequestDraft,
  type AgentRequestDraft,
  ProjectToolAgentInputError,
  readFlag,
  requireRecordId
} from '../../shared/project-tool-agent-input'
import { compactSendResult } from './project-tool-agent-results'
import { applyAgentCaptures, requestRecord } from './project-tool-request-records'
import { parseAgentCaptures, parseAgentFolder } from '../../shared/project-tool-request-extras'
import { allRequestFolderPaths, buildRequestTree } from '../../shared/request-folders'
import { parseEnvironmentUpdate } from './project-tool-request-input'

const AGENT_SEND_TIMEOUT_MS = 20_000

export function findEnvironment(ctx: AgentContext, ref: string): RequestEnvironment | null {
  const key = ref.trim().toLowerCase()
  return (
    ctx.deps.data
      .list(ctx.projectId, 'request-environments')
      .find((env) => env.id === ref || env.name.trim().toLowerCase() === key) ?? null
  )
}

function requestedEnvironment(ctx: AgentContext, args: AgentArgs): RequestEnvironment | null {
  const ref = typeof args.environment === 'string' ? args.environment.trim() : ''
  if (!ref) {
    return null
  }
  const environment = findEnvironment(ctx, ref)
  if (!environment) {
    throw new ProjectToolAgentInputError(
      `No environment '${ref}' in this project. list_requests shows them; set_request_environment makes one.`
    )
  }
  return environment
}

function savedRequest(ctx: AgentContext, args: AgentArgs): SavedRequest | null {
  if (args.request_id === undefined || args.request_id === null || args.request_id === '') {
    return null
  }
  const id = requireRecordId(args, 'request_id')
  const saved = ctx.deps.data.get(ctx.projectId, 'requests', id)
  if (!saved) {
    throw new ProjectToolAgentInputError(
      `No saved request ${id} in this project. list_requests shows them.`
    )
  }
  return saved
}

/** Values as an agent may see them: secrets masked so they never land in a transcript. */
function describeEnvironment(environment: RequestEnvironment): Record<string, unknown> {
  const secrets = secretVariableNames(environment.secretNames)
  return {
    environment_id: environment.id,
    name: environment.name,
    variables: hideSecretVariables(environment.variables, secrets, SECRET_VARIABLE_MASK),
    secret: [...secrets],
    ...(environment.unreadableSecrets ? { unreadable: environment.unreadableSecrets } : {})
  }
}

function agentBody(body: RequestBody): unknown {
  switch (body.kind) {
    case 'none':
      return null
    case 'json':
      return { json: body.text }
    case 'form':
      return { form: body.fields }
    case 'raw':
      return { raw: body.text, content_type: body.contentType }
  }
}

function describeHistory(entry: RequestHistoryEntry): Record<string, unknown> {
  return {
    method: entry.method,
    url: entry.url,
    status: entry.status,
    time_ms: Math.round(entry.durationMs),
    sent_at: new Date(entry.sentAt).toISOString(),
    ...(entry.requestId ? { request_id: entry.requestId } : {}),
    ...(entry.error ? { error: entry.error } : {})
  }
}

function contentTypeNote(draft: AgentRequestDraft): Record<string, unknown> {
  const choice = requestContentTypeChoice(draft)
  return contentTypesDiffer(choice)
    ? {
        content_type_note: `The Content-Type header (${choice.header}) is sent; the body's content_type (${choice.body}) is ignored.`
      }
    : {}
}

async function sendForAgent(
  ctx: AgentContext,
  requestId: string,
  draft: AgentRequestDraft,
  environment: RequestEnvironment | null
): Promise<{ response: RequestSendResult } | { error: string }> {
  const variables = environment?.variables ?? {}
  const parts = {
    url: draft.url,
    headers: draft.headers,
    queryParams: draft.queryParams,
    body: draft.body
  }
  const unreadable = unreadableSecretsUsed(parts, environment?.unreadableSecrets)
  if (unreadable.length > 0) {
    return {
      error: `Not sent: Muster could not decrypt ${unreadable.join(', ')}. Restart Muster and allow keychain access, or set the value again.`
    }
  }
  const publicVariables = hideSecretVariables(
    variables,
    secretVariableNames(environment?.secretNames),
    null
  )
  try {
    const response = await ctx.deps.service('sendRequest')({
      sendId: (ctx.deps.newId ?? randomUUID)(),
      worktreeId: ctx.caller.worktreeId,
      projectId: ctx.projectId,
      requestId,
      method: draft.method,
      ...applyRequestVariables(parts, variables),
      historyUrl: buildRequestMessage({
        method: draft.method,
        ...applyRequestVariables(parts, publicVariables)
      }).url,
      timeoutMs: AGENT_SEND_TIMEOUT_MS
    })
    return { response }
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) }
  }
}

export async function openRequest(ctx: AgentContext, args: AgentArgs): Promise<unknown> {
  const existing = savedRequest(ctx, args)
  const draft = parseAgentRequestDraft(args, existing ?? undefined)
  const environment = requestedEnvironment(ctx, args)
  const send = readFlag(args, 'send')
  const saveOnly = readFlag(args, 'save_only')
  const placement = { folder: parseAgentFolder(args), captures: parseAgentCaptures(args) }
  const saved = ctx.deps.data.save(
    ctx.projectId,
    'requests',
    requestRecord(ctx, draft, existing, placement, ctx.deps.data.list(ctx.projectId, 'requests'))
  )
  const variables = environment?.variables ?? {}
  const unresolved = unresolvedRequestVariables(draft, variables)
  // Why: sending first lets the tab show this response instead of sending a second time.
  const outcome = send ? await sendForAgent(ctx, saved.id, draft, environment) : null
  const result: Record<string, unknown> = {
    request_id: saved.id,
    name: saved.name,
    method: saved.method,
    url: saved.url,
    ...(saved.folder ? { folder: saved.folder } : {}),
    ...(existing ? { updated: true } : {}),
    ...(environment ? { environment: environment.name } : {}),
    ...(unresolved.length > 0 ? { unresolved_variables: unresolved } : {}),
    ...contentTypeNote(draft),
    tab: saveOnly
      ? 'not opened: save_only'
      : tabStatus(ctx, {
          kind: 'requests',
          requestId: saved.id,
          label: saved.name,
          ...(outcome && 'response' in outcome ? { response: outcome.response } : {}),
          ...(environment ? { environment: { projectId: ctx.projectId, id: environment.id } } : {})
        })
  }
  if (!outcome) {
    return result
  }
  return 'response' in outcome
    ? {
        ...result,
        response: compactSendResult(outcome.response),
        ...applyAgentCaptures(ctx, saved, environment, outcome.response)
      }
    : { ...result, send_error: outcome.error }
}

export function listRequests(ctx: AgentContext, args: AgentArgs): unknown {
  const one = savedRequest(ctx, args)
  if (one) {
    return {
      request_id: one.id,
      name: one.name,
      method: one.method,
      url: one.url,
      folder: one.folder ?? '',
      headers: one.headers,
      query: one.queryParams,
      body: agentBody(one.body),
      ...(one.captures?.length
        ? {
            captures: one.captures.map((capture) => ({
              variable: capture.variable,
              from: capture.source,
              path: capture.path,
              enabled: capture.enabled
            }))
          }
        : {})
    }
  }
  const raw = Number(args.limit ?? 10)
  const limit = Number.isFinite(raw) ? Math.min(Math.max(Math.trunc(raw), 0), 50) : 10
  const saved = ctx.deps.data.list(ctx.projectId, 'requests')
  const requests = [...saved].sort((left, right) => right.updatedAt - left.updatedAt)
  const tree = buildRequestTree(saved, ctx.deps.data.list(ctx.projectId, 'request-folders'))
  const history = ctx.deps.data
    .list(ctx.projectId, 'request-history')
    .sort((left, right) => right.sentAt - left.sentAt)
  return {
    requests: requests.map((request) => ({
      request_id: request.id,
      name: request.name,
      method: request.method,
      url: request.url,
      ...(request.folder ? { folder: request.folder } : {})
    })),
    folders: allRequestFolderPaths(tree),
    environments: ctx.deps.data
      .list(ctx.projectId, 'request-environments')
      .map(describeEnvironment),
    history: history.slice(0, limit).map(describeHistory)
  }
}

export function setRequestEnvironment(ctx: AgentContext, args: AgentArgs): unknown {
  const update = parseEnvironmentUpdate(args)
  const existing = findEnvironment(ctx, update.name)
  const variables = { ...existing?.variables, ...update.fileValues, ...update.variables }
  for (const name of update.remove) {
    delete variables[name]
  }
  const secrets = secretVariableNames(existing?.secretNames)
  // Why: plain values are readable by the agent, so a stored secret stays masked unless replaced.
  const unmasked = update.notSecret.filter(
    (name) =>
      secrets.has(name) &&
      Object.hasOwn(variables, name) &&
      !Object.hasOwn(update.variables, name) &&
      !Object.hasOwn(update.fileValues, name)
  )
  if (unmasked.length > 0) {
    throw new ProjectToolAgentInputError(
      `${unmasked.join(', ')} is a saved secret, so it stays masked. Send a new value for it in the same call, or ask the user to unmask it in Requests. Nothing was changed.`
    )
  }
  for (const name of update.secret) {
    secrets.add(name)
  }
  // Why: .env files hold keys and tokens, so their values start secret.
  for (const name of Object.keys(update.fileValues)) {
    secrets.add(name)
  }
  for (const name of update.notSecret) {
    secrets.delete(name)
  }
  const saved = ctx.deps.data.save(ctx.projectId, 'request-environments', {
    ...(existing ? { id: existing.id } : {}),
    projectId: ctx.projectId,
    name: existing?.name ?? update.name,
    variables,
    secretNames: [...secrets].filter((name) => Object.hasOwn(variables, name))
  })
  const fromFile = Object.keys(update.fileValues)
  return {
    ...describeEnvironment(saved),
    ...(existing ? {} : { created: true }),
    ...(fromFile.length > 0 ? { from_env_file: fromFile } : {})
  }
}
