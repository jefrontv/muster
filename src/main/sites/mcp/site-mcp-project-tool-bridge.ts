// Calls the app's Requests and Lighthouse ops from the MCP process, and holds on a running Lighthouse test.
import type { ProjectToolAgentOp } from '../../project-tool-data/project-tool-agent-op-names'
import { SiteMcpToolError } from './site-mcp-arguments'
import type { SiteMcpContext } from './site-mcp-context'
import { holdInSlices } from './site-mcp-held-wait'

export async function callProjectToolOp(
  context: SiteMcpContext,
  op: ProjectToolAgentOp,
  args: Record<string, unknown>
): Promise<Record<string, unknown>> {
  if (!context.projectToolOp) {
    throw new SiteMcpToolError('This Muster build has no Requests or Lighthouse tools.')
  }
  const answer = await context.projectToolOp(op, args)
  return answer && typeof answer === 'object' ? (answer as Record<string, unknown>) : {}
}

/** Waits up to waitSeconds for the run, in bridge-sized slices with progress between them. */
export async function holdLighthouseRun(
  context: SiteMcpContext,
  runId: string,
  waitSeconds: number
): Promise<Record<string, unknown>> {
  const result = await holdInSlices({
    context,
    waitSeconds,
    attempt: (waitMs) =>
      callProjectToolOp(context, 'wait_lighthouse', { run_id: runId, wait_ms: waitMs }),
    done: (answer) => answer.status !== 'running',
    describe: () => 'Lighthouse is still running'
  })
  return result.status === 'running'
    ? {
        ...result,
        next_step: `Still running. Call run_lighthouse with run_id "${runId}" to keep waiting.`
      }
    : result
}
