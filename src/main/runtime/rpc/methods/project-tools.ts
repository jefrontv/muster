// Requests and Lighthouse ops for the `muster request` and `muster lighthouse` CLI commands.
import { z } from 'zod'
import { defineMethod, type RpcMethod } from '../core'
import { OptionalString, requiredString } from '../schemas'
import { PROJECT_TOOL_AGENT_OPS } from '../../../project-tool-data/project-tool-agent-op-names'
import { runProjectToolAgentOp } from '../../../project-tool-data/project-tool-agent-ops'
import { createProjectToolAgentDeps } from '../../../project-tool-data/project-tool-agent-deps'

const ProjectToolsRun = z.object({
  op: z.enum(PROJECT_TOOL_AGENT_OPS),
  args: z.record(z.string(), z.unknown()).optional(),
  cwd: requiredString('Missing cwd'),
  worktreeId: OptionalString,
  agent: OptionalString
})

export const PROJECT_TOOL_METHODS: RpcMethod[] = [
  defineMethod({
    name: 'projectTools.run',
    params: ProjectToolsRun,
    handler: async (params, { runtime }) =>
      runProjectToolAgentOp(
        createProjectToolAgentDeps(() => runtime),
        params.op,
        params.args ?? {},
        {
          cwd: params.cwd,
          agent: params.agent?.trim() || 'muster cli',
          worktreeId: params.worktreeId ?? null
        }
      )
  })
]
