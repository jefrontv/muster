// The Requests and Lighthouse operations agents run, answered in the app for the MCP bridge and the CLI.
import type { ProjectToolDataResult } from '../../shared/project-tool-data-types'
import type { LighthouseAuthor, LighthouseRunRecord } from '../../shared/lighthouse-types'
import {
  describeNoteTarget,
  parseLighthouseNoteTarget,
  parseLighthouseStart,
  ProjectToolAgentInputError,
  requireMarkdown,
  requireRecordId
} from '../../shared/project-tool-agent-input'
import {
  compactAuditDetail,
  compactLighthouseRun,
  compactRunRow
} from './project-tool-agent-results'
import { resolveProjectToolCaller, type ProjectToolAgentSource } from './project-tool-agent-caller'
import type { ProjectToolAgentOp } from '../../shared/project-tool-agent-op-names'
import {
  tabStatus,
  type AgentArgs,
  type AgentContext,
  type ProjectToolAgentDeps
} from './project-tool-agent-context'
import { listRequests, openRequest, setRequestEnvironment } from './project-tool-request-ops'
import { requestFolders } from './project-tool-request-folder-ops'
import { importHttpFile, saveRequests } from './project-tool-request-save'

export type { ProjectToolAgentDeps } from './project-tool-agent-context'

type Args = AgentArgs
type Context = AgentContext

/** One bridge or RPC call holds at most this long; callers loop for longer waits. */
export const LIGHTHOUSE_WAIT_SLICE_MAX_MS = 15_000

function unwrap<T>(result: ProjectToolDataResult<T>): T {
  if (!result.ok) {
    if (result.code === 'error') {
      throw new Error(result.message)
    }
    throw new ProjectToolAgentInputError(result.message)
  }
  return result.value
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

async function startLighthouse(ctx: Context, args: Args): Promise<unknown> {
  const options = parseLighthouseStart(args)
  const run = unwrap(
    await ctx.deps.service('startLighthouseRun')({ ...options, projectId: ctx.projectId })
  )
  return {
    run_id: run.id,
    status: run.status,
    url: run.url,
    ...(run.name ? { name: run.name } : {}),
    device: run.device,
    tab: tabStatus(ctx, {
      kind: 'lighthouse',
      runId: run.id,
      url: run.url,
      ...(run.name ? { label: run.name } : {})
    })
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
    case 'list_requests':
      return listRequests(ctx, args)
    case 'set_request_environment':
      return setRequestEnvironment(ctx, args)
    case 'save_requests':
      return saveRequests(ctx, args)
    case 'request_folders':
      return requestFolders(ctx, args)
    case 'import_http_file':
      return importHttpFile(ctx, args)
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
