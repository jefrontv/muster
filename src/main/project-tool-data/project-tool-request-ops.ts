// Agent ops for the Requests tab: open or update a saved request, list what the project has, set environments.
import { randomUUID } from 'node:crypto'
import { buildRequestMessage } from '../../shared/request-message'
import {
  hideSecretVariables,
  SECRET_VARIABLE_MASK,
  secretVariableNames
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
import { parseEnvironmentUpdate } from './project-tool-request-input'

const AGENT_SEND_TIMEOUT_MS = 20_000

function findEnvironment(ctx: AgentContext, ref: string): RequestEnvironment | null {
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
    secret: [...secrets]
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
  const saved = ctx.deps.data.save(ctx.projectId, 'requests', {
    ...(existing ? { id: existing.id } : {}),
    projectId: ctx.projectId,
    name: draft.name,
    method: draft.method,
    url: draft.url,
    headers: draft.headers,
    queryParams: draft.queryParams,
    body: draft.body,
    createdAt: existing?.createdAt ?? ctx.now,
    updatedAt: ctx.now
  })
  const variables = environment?.variables ?? {}
  const unresolved = unresolvedRequestVariables(draft, variables)
  // Why: sending first lets the tab show this response instead of sending a second time.
  const outcome = send ? await sendForAgent(ctx, saved.id, draft, environment) : null
  const result: Record<string, unknown> = {
    request_id: saved.id,
    name: saved.name,
    method: saved.method,
    url: saved.url,
    ...(existing ? { updated: true } : {}),
    ...(environment ? { environment: environment.name } : {}),
    ...(unresolved.length > 0 ? { unresolved_variables: unresolved } : {}),
    tab: tabStatus(ctx, {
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
    ? { ...result, response: compactSendResult(outcome.response) }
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
      headers: one.headers,
      query: one.queryParams,
      body: agentBody(one.body)
    }
  }
  const raw = Number(args.limit ?? 10)
  const limit = Number.isFinite(raw) ? Math.min(Math.max(Math.trunc(raw), 0), 50) : 10
  const requests = ctx.deps.data
    .list(ctx.projectId, 'requests')
    .sort((left, right) => right.updatedAt - left.updatedAt)
  const history = ctx.deps.data
    .list(ctx.projectId, 'request-history')
    .sort((left, right) => right.sentAt - left.sentAt)
  return {
    requests: requests.map((request) => ({
      request_id: request.id,
      name: request.name,
      method: request.method,
      url: request.url
    })),
    environments: ctx.deps.data
      .list(ctx.projectId, 'request-environments')
      .map(describeEnvironment),
    history: history.slice(0, limit).map(describeHistory)
  }
}

export function setRequestEnvironment(ctx: AgentContext, args: AgentArgs): unknown {
  const update = parseEnvironmentUpdate(args)
  const existing = findEnvironment(ctx, update.name)
  const variables = { ...existing?.variables, ...update.variables }
  for (const name of update.remove) {
    delete variables[name]
  }
  const secrets = secretVariableNames(existing?.secretNames)
  for (const name of update.secret) {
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
  return { ...describeEnvironment(saved), ...(existing ? {} : { created: true }) }
}
