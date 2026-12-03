// Saved-request records agent ops write: folder placement, order, captures and capture results.
import {
  applyCapturedValues,
  evaluateCaptures,
  type CaptureOutcome
} from '../../shared/request-captures'
import { nextRequestOrder } from '../../shared/request-folder-changes'
import { normalizeRequestFolder } from '../../shared/request-folders'
import { SECRET_VARIABLE_MASK, secretVariableNames } from '../../shared/request-secret-variables'
import type { AgentRequestDraft } from '../../shared/project-tool-agent-input'
import type {
  RequestCapture,
  RequestEnvironment,
  RequestSendResult,
  SavedRequest
} from '../../shared/requests-types'
import type { AgentContext } from './project-tool-agent-context'

export type RequestPlacement = {
  /** Undefined keeps the saved folder; "" is the top level. */
  folder?: string
  /** Undefined keeps the saved captures; [] clears them. */
  captures?: RequestCapture[]
}

const SHOWN_VALUE_CHARS = 200

export function requestRecord(
  ctx: AgentContext,
  draft: AgentRequestDraft,
  existing: SavedRequest | null,
  placement: RequestPlacement,
  requests: readonly SavedRequest[]
): Omit<SavedRequest, 'id'> & { id?: string } {
  const currentFolder = normalizeRequestFolder(existing?.folder)
  const folder = placement.folder ?? currentFolder
  const order =
    existing && folder === currentFolder ? existing.order : nextRequestOrder(requests, folder)
  const captures = placement.captures ?? existing?.captures ?? []
  return {
    ...(existing ? { id: existing.id } : {}),
    projectId: ctx.projectId,
    name: draft.name,
    method: draft.method,
    url: draft.url,
    headers: draft.headers,
    queryParams: draft.queryParams,
    body: draft.body,
    ...(folder ? { folder } : {}),
    ...(order === undefined ? {} : { order }),
    ...(captures.length > 0 ? { captures } : {}),
    createdAt: existing?.createdAt ?? ctx.now,
    updatedAt: ctx.now
  }
}

/** A saved request with this name (any case) in this folder. */
export function findRequestByName(
  requests: readonly SavedRequest[],
  name: string,
  folder: string
): SavedRequest | null {
  const key = name.trim().toLowerCase()
  return (
    requests.find(
      (request) =>
        normalizeRequestFolder(request.folder) === folder &&
        request.name.trim().toLowerCase() === key
    ) ?? null
  )
}

function shownCapture(outcome: CaptureOutcome, secrets: ReadonlySet<string>): string {
  if (!('value' in outcome)) {
    return `not captured: ${outcome.error}`
  }
  if (secrets.has(outcome.variable)) {
    return SECRET_VARIABLE_MASK
  }
  return outcome.value.length > SHOWN_VALUE_CHARS
    ? `${outcome.value.slice(0, SHOWN_VALUE_CHARS)}…`
    : outcome.value
}

/** Runs the request's captures on a response and keeps the values in the environment. */
export function applyAgentCaptures(
  ctx: AgentContext,
  request: SavedRequest,
  environment: RequestEnvironment | null,
  response: RequestSendResult
): Record<string, unknown> {
  if (response.error) {
    return {}
  }
  const outcomes = evaluateCaptures(request.captures, {
    headers: response.headers,
    text: response.body.text
  })
  if (outcomes.length === 0) {
    return {}
  }
  const secrets = secretVariableNames(environment?.secretNames)
  const captured = Object.fromEntries(
    outcomes.map((outcome) => [outcome.variable, shownCapture(outcome, secrets)])
  )
  if (!environment) {
    return {
      captured,
      capture_note: 'No environment was given, so the captured values were not kept.'
    }
  }
  const variables = applyCapturedValues(environment.variables, outcomes)
  if (variables) {
    ctx.deps.data.save(ctx.projectId, 'request-environments', { ...environment, variables })
  }
  return { captured, captured_into: environment.name }
}
