// The Requests and Lighthouse operations agents run, answered in the app for the MCP bridge and the CLI.
import { randomUUID } from 'node:crypto'
import type { ProjectToolOpenTabRequest } from '../../shared/project-tool-open-tab-types'
import type { ProjectToolDataResult } from '../../shared/project-tool-data-types'
import type { LighthouseAuthor, LighthouseRunRecord } from '../../shared/lighthouse-types'
import type { HttpMethod } from '../../shared/requests-types'
import {
  describeNoteTarget,
  parseAgentRequestDraft,
  parseLighthouseNoteTarget,
  parseLighthouseStart,
  ProjectToolAgentInputError,
  readFlag,
  requireMarkdown,
  requireRecordId
} from './project-tool-agent-input'
import {
  compactAuditDetail,
  compactLighthouseRun,
  compactRunRow,
  compactSendResult
} from './project-tool-agent-results'
import {
  resolveProjectToolCaller,
  type ProjectToolAgentSource,
  type ProjectToolCaller,
  type ProjectToolWorkspaces
} from './project-tool-agent-caller'
import type { ProjectToolDataStore } from './project-tool-data-store'
import type { ProjectToolServices } from './project-tool-services'
import type { ProjectToolAgentOp } from './project-tool-agent-op-names'

/** One bridge or RPC call holds at most this long; callers loop for longer waits. */
export const LIGHTHOUSE_WAIT_SLICE_MAX_MS = 15_000

const AGENT_SEND_TIMEOUT_MS = 20_000
// The tab re-sends on open only for methods that are safe to repeat.
const REPLAYABLE_METHODS = new Set<HttpMethod>(['GET', 'HEAD', 'OPTIONS'])

export type ProjectToolAgentDeps = {
  data: Pick<ProjectToolDataStore, 'get' | 'list' | 'save'>
  service: <K extends keyof ProjectToolServices>(name: K) => ProjectToolServices[K]
  workspaces: () => Promise<ProjectToolWorkspaces>
  /** False when no Muster window can show the tab. */
  openTab: (request: ProjectToolOpenTabRequest) => boolean
  now?: () => number
  newId?: () => string
}

type Args = Record<string, unknown>

type Context = {
  deps: ProjectToolAgentDeps
  caller: ProjectToolCaller
  projectId: string
  source: ProjectToolAgentSource
  now: number
}

function unwrap<T>(result: ProjectToolDataResult<T>): T {
  if (!result.ok) {
    if (result.code === 'error') {
      throw new Error(result.message)
    }
    throw new ProjectToolAgentInputError(result.message)
  }
  return result.value
}

function tabStatus(ctx: Context, request: Omit<ProjectToolOpenTabRequest, 'worktreeId'>): string {
  if (!ctx.caller.worktreeId) {
    return 'not opened: no Muster workspace contains your working directory'
  }
  return ctx.deps.openTab({ ...request, worktreeId: ctx.caller.worktreeId })
    ? 'opened'
    : 'not opened: no Muster window is open'
}

function requireRun(ctx: Context, args: Args): LighthouseRunRecord {
  const runId = requireRecordId(args, 'run_id')
  const run = ctx.deps.data.get(ctx.projectId, 'lighthouse-runs', runId)
  if (!run) {
    throw new ProjectToolAgentInputError(
      `No Lighthouse run ${runId} in this project. list_lighthouse_runs shows them.`
    )
  }
  return run
}

function agentAuthor(ctx: Context): LighthouseAuthor {
  return { kind: 'agent', name: ctx.source.agent.slice(0, 80) || 'agent' }
}

async function openRequest(ctx: Context, args: Args): Promise<unknown> {
  const draft = parseAgentRequestDraft(args)
  const send = readFlag(args, 'send')
  const saved = ctx.deps.data.save(ctx.projectId, 'requests', {
    projectId: ctx.projectId,
    name: draft.name,
    method: draft.method,
    url: draft.url,
    headers: draft.headers,
    queryParams: draft.queryParams,
    body: draft.body,
    createdAt: ctx.now,
    updatedAt: ctx.now
  })
  const result: Record<string, unknown> = {
    request_id: saved.id,
    name: saved.name,
    method: saved.method,
    url: saved.url,
    tab: tabStatus(ctx, {
      kind: 'requests',
      requestId: saved.id,
      autoSend: send && REPLAYABLE_METHODS.has(draft.method)
    })
  }
  if (!send) {
    return result
  }
  try {
    const response = await ctx.deps.service('sendRequest')({
      sendId: (ctx.deps.newId ?? randomUUID)(),
      worktreeId: ctx.caller.worktreeId,
      projectId: ctx.projectId,
      requestId: saved.id,
      method: draft.method,
      url: draft.url,
      headers: draft.headers,
      queryParams: draft.queryParams,
      body: draft.body,
      timeoutMs: AGENT_SEND_TIMEOUT_MS
    })
    return { ...result, response: compactSendResult(response) }
  } catch (error) {
    return { ...result, send_error: error instanceof Error ? error.message : String(error) }
  }
}

async function startLighthouse(ctx: Context, args: Args): Promise<unknown> {
  const options = parseLighthouseStart(args)
  const run = unwrap(
    await ctx.deps.service('startLighthouseRun')({ ...options, projectId: ctx.projectId })
  )
  return {
    run_id: run.id,
    status: run.status,
    url: run.url,
    device: run.device,
    tab: tabStatus(ctx, { kind: 'lighthouse', runId: run.id, url: run.url })
  }
}

async function settledWithin(
  wait: Promise<LighthouseRunRecord>,
  waitMs: number
): Promise<LighthouseRunRecord | null> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), waitMs)
  })
  try {
    return await Promise.race([wait, timeout])
  } finally {
    clearTimeout(timer)
  }
}

async function waitLighthouse(ctx: Context, args: Args): Promise<unknown> {
  let run = requireRun(ctx, args)
  const raw = Number(args.wait_ms ?? 0)
  const waitMs = Number.isFinite(raw)
    ? Math.min(Math.max(Math.trunc(raw), 0), LIGHTHOUSE_WAIT_SLICE_MAX_MS)
    : 0
  if (run.status === 'running' && waitMs > 0) {
    const settled = await settledWithin(
      ctx.deps.service('waitForLighthouseRun')(ctx.projectId, run.id),
      waitMs
    )
    run = settled ?? ctx.deps.data.get(ctx.projectId, 'lighthouse-runs', run.id) ?? run
  }
  if (run.status !== 'done') {
    return compactLighthouseRun(run, null)
  }
  const overview = await ctx.deps.service('lighthouseOverview')(ctx.projectId, run.id)
  return compactLighthouseRun(run, overview.ok ? overview.value : null)
}

async function lighthouseAudit(ctx: Context, args: Args): Promise<unknown> {
  const run = requireRun(ctx, args)
  const auditId = typeof args.audit_id === 'string' ? args.audit_id.trim() : ''
  if (!auditId || auditId.length > 200) {
    throw new ProjectToolAgentInputError("'audit_id' is required.")
  }
  const detail = unwrap(await ctx.deps.service('lighthouseAudit')(ctx.projectId, run.id, auditId))
  return { run_id: run.id, audit: compactAuditDetail(detail) }
}

function addNote(ctx: Context, args: Args): unknown {
  const run = requireRun(ctx, args)
  const target = parseLighthouseNoteTarget(args.target)
  const note = ctx.deps.data.save(ctx.projectId, 'lighthouse-notes', {
    runId: run.id,
    target,
    markdown: requireMarkdown(args),
    author: agentAuthor(ctx),
    createdAt: ctx.now
  })
  return { note_id: note.id, run_id: run.id, target: describeNoteTarget(target) }
}

function setSummary(ctx: Context, args: Args): unknown {
  const run = requireRun(ctx, args)
  ctx.deps.data.save(ctx.projectId, 'lighthouse-summaries', {
    id: run.id,
    runId: run.id,
    markdown: requireMarkdown(args),
    author: agentAuthor(ctx),
    updatedAt: ctx.now
  })
  return { run_id: run.id, summary: 'saved' }
}

function listRuns(ctx: Context, args: Args): unknown {
  const url = typeof args.url === 'string' ? args.url.trim() : ''
  const raw = Number(args.limit ?? 10)
  const limit = Number.isFinite(raw) ? Math.min(Math.max(Math.trunc(raw), 1), 50) : 10
  const runs = ctx.deps.data
    .list(ctx.projectId, 'lighthouse-runs')
    .filter((run) => !url || run.url === url || run.url.includes(url))
    .sort((left, right) => right.startedAt - left.startedAt)
  return { runs: runs.slice(0, limit).map(compactRunRow), total: runs.length }
}

export async function runProjectToolAgentOp(
  deps: ProjectToolAgentDeps,
  op: ProjectToolAgentOp,
  args: Args,
  source: ProjectToolAgentSource
): Promise<unknown> {
  const caller = resolveProjectToolCaller(source, await deps.workspaces())
  if (!caller.projectId) {
    throw new ProjectToolAgentInputError(
      'No Muster project contains your working directory, so there is nowhere to save this. Run from inside a project open in Muster.'
    )
  }
  const ctx: Context = {
    deps,
    caller,
    projectId: caller.projectId,
    source,
    now: (deps.now ?? Date.now)()
  }
  switch (op) {
    case 'open_request':
      return openRequest(ctx, args)
    case 'start_lighthouse':
      return startLighthouse(ctx, args)
    case 'wait_lighthouse':
      return waitLighthouse(ctx, args)
    case 'get_lighthouse_audit':
      return lighthouseAudit(ctx, args)
    case 'add_lighthouse_note':
      return addNote(ctx, args)
    case 'set_lighthouse_summary':
      return setSummary(ctx, args)
    case 'list_lighthouse_runs':
      return listRuns(ctx, args)
  }
}
