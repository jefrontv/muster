// The Requests and Lighthouse route on the site write bridge: muster-sites MCP tools reach the app here.
import { ProjectToolAgentInputError } from '../../shared/project-tool-agent-input'
import {
  isProjectToolAgentOp,
  type ProjectToolAgentOp
} from '../../shared/project-tool-agent-op-names'
import type { ProjectToolAgentSource } from './project-tool-agent-caller'
import { ProjectToolDataError } from './project-tool-data-store'

export const PROJECT_TOOL_BRIDGE_ROUTE = '/project-tools/tool'

export type ProjectToolBridgeCallbacks = {
  /** Absent = this build has no Requests or Lighthouse tools. */
  onProjectToolOp?: (
    op: ProjectToolAgentOp,
    args: Record<string, unknown>,
    source: ProjectToolAgentSource
  ) => Promise<unknown>
}

type Reply = (status: number, payload: unknown) => void

export async function answerProjectToolBridgeRoute(
  body: Record<string, unknown>,
  reply: Reply,
  callbacks: ProjectToolBridgeCallbacks
): Promise<void> {
  if (!callbacks.onProjectToolOp) {
    reply(501, { error: 'this build has no Requests or Lighthouse tools' })
    return
  }
  const source = body.source as Partial<ProjectToolAgentSource> | undefined
  if (
    !isProjectToolAgentOp(body.op) ||
    typeof source?.cwd !== 'string' ||
    typeof source.agent !== 'string'
  ) {
    reply(400, { error: 'op, source.cwd and source.agent are required' })
    return
  }
  const args =
    body.args && typeof body.args === 'object' && !Array.isArray(body.args)
      ? (body.args as Record<string, unknown>)
      : {}
  const worktreeId =
    typeof source.worktreeId === 'string' && source.worktreeId && source.worktreeId.length <= 400
      ? source.worktreeId
      : null
  try {
    const value = await callbacks.onProjectToolOp(body.op, args, {
      cwd: source.cwd,
      agent: source.agent.slice(0, 80),
      worktreeId
    })
    reply(200, { value })
  } catch (error) {
    // The agent reads the message, so bad arguments are 400s with the reason.
    const known =
      error instanceof ProjectToolAgentInputError ||
      (error instanceof ProjectToolDataError && error.code !== 'error')
    reply(known ? 400 : 500, { error: error instanceof Error ? error.message : String(error) })
  }
}
