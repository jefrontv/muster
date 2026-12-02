// `muster lighthouse run|status|list|audit|note|summary`: the CLI twins of the Lighthouse MCP tools.
import type { CommandHandler, HandlerContext } from '../dispatch'
import {
  getOptionalPositiveIntegerFlag,
  getOptionalStringFlag,
  getRequiredStringFlag
} from '../flags'
import { printResult } from '../format'
import type { RuntimeRpcSuccess } from '../runtime-client'
import { callProjectTool, type ProjectToolResult } from './project-tool-call'

const DEFAULT_TIMEOUT_SECONDS = 300
// Short RPC waits survive sockets that drop long idle requests.
const WAIT_SLICE_MS = 10_000
const RPC_SLACK_MS = 15_000
export const LIGHTHOUSE_EXIT = { done: 0, error: 1, running: 2 }

async function waitForRun(
  ctx: HandlerContext,
  runId: string
): Promise<RuntimeRpcSuccess<ProjectToolResult>> {
  const timeoutMs =
    (getOptionalPositiveIntegerFlag(ctx.flags, 'timeout') ?? DEFAULT_TIMEOUT_SECONDS) * 1000
  const deadline = Date.now() + timeoutMs
  for (;;) {
    const waitMs = Math.max(0, Math.min(WAIT_SLICE_MS, deadline - Date.now()))
    const response = await callProjectTool(
      ctx,
      'wait_lighthouse',
      { run_id: runId, wait_ms: waitMs },
      waitMs + RPC_SLACK_MS
    )
    if (response.result.status !== 'running' || Date.now() >= deadline) {
      return response
    }
  }
}

function entries(value: unknown, suffix = ''): string {
  return Object.entries((value ?? {}) as Record<string, unknown>)
    .map(([key, entry]) => `${key} ${entry === null ? '-' : String(entry)}${suffix}`)
    .join(', ')
}

export function formatLighthouseRun(result: ProjectToolResult): string {
  const lines = [`run_id: ${String(result.run_id)}`, `status: ${String(result.status)}`]
  if (typeof result.error === 'string') {
    lines.push(`error: ${result.error}`)
  }
  if (result.scores) {
    lines.push(`scores: ${entries(result.scores)}`)
  }
  const vitals = result.vitals as Record<string, { ms?: number; value?: number }> | null
  if (vitals) {
    const shown = Object.entries(vitals).map(([id, metric]) =>
      metric.ms !== undefined ? `${id} ${metric.ms} ms` : `${id} ${String(metric.value)}`
    )
    lines.push(`vitals: ${shown.join(', ')}`)
  }
  for (const insight of (result.insights ?? []) as { severity: string; title: string }[]) {
    lines.push(`  [${insight.severity}] ${insight.title}`)
  }
  if (typeof result.next_step === 'string') {
    lines.push(result.next_step)
  }
  return lines.join('\n')
}

function printRun(ctx: HandlerContext, response: RuntimeRpcSuccess<ProjectToolResult>): void {
  const running = response.result.status === 'running'
  const result = running
    ? {
        ...response.result,
        next_step: `Still running. Run: muster lighthouse status ${String(response.result.run_id)}`
      }
    : response.result
  printResult({ ...response, result }, ctx.json, formatLighthouseRun)
  process.exitCode = running
    ? LIGHTHOUSE_EXIT.running
    : result.status === 'failed'
      ? LIGHTHOUSE_EXIT.error
      : LIGHTHOUSE_EXIT.done
}

function printJsonish(ctx: HandlerContext, response: RuntimeRpcSuccess<ProjectToolResult>): void {
  printResult(response, ctx.json, (result) => JSON.stringify(result, null, 2))
}

export const LIGHTHOUSE_HANDLERS: Record<string, CommandHandler> = {
  'lighthouse run': async (ctx) => {
    const started = await callProjectTool(ctx, 'start_lighthouse', {
      url: getRequiredStringFlag(ctx.flags, 'url'),
      name: getOptionalStringFlag(ctx.flags, 'name'),
      device: getOptionalStringFlag(ctx.flags, 'device'),
      categories: getOptionalStringFlag(ctx.flags, 'categories')
    })
    const runId = String(started.result.run_id)
    if (ctx.flags.get('detach') === true) {
      printJsonish(ctx, started)
      return
    }
    printRun(ctx, await waitForRun(ctx, runId))
  },
  'lighthouse status': async (ctx) => {
    printRun(ctx, await waitForRun(ctx, getRequiredStringFlag(ctx.flags, 'run-id')))
  },
  'lighthouse list': async (ctx) => {
    printJsonish(
      ctx,
      await callProjectTool(ctx, 'list_lighthouse_runs', {
        url: getOptionalStringFlag(ctx.flags, 'url'),
        limit: getOptionalPositiveIntegerFlag(ctx.flags, 'limit')
      })
    )
  },
  'lighthouse audit': async (ctx) => {
    printJsonish(
      ctx,
      await callProjectTool(ctx, 'get_lighthouse_audit', {
        run_id: getRequiredStringFlag(ctx.flags, 'run-id'),
        audit_id: getRequiredStringFlag(ctx.flags, 'audit-id')
      })
    )
  },
  'lighthouse note': async (ctx) => {
    printJsonish(
      ctx,
      await callProjectTool(ctx, 'add_lighthouse_note', {
        run_id: getRequiredStringFlag(ctx.flags, 'run-id'),
        target: getOptionalStringFlag(ctx.flags, 'target') ?? 'run',
        markdown: getRequiredStringFlag(ctx.flags, 'markdown')
      })
    )
  },
  'lighthouse summary': async (ctx) => {
    printJsonish(
      ctx,
      await callProjectTool(ctx, 'set_lighthouse_summary', {
        run_id: getRequiredStringFlag(ctx.flags, 'run-id'),
        markdown: getRequiredStringFlag(ctx.flags, 'markdown')
      })
    )
  }
}
