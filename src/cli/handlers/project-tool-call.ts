// Shared plumbing for `muster request` and `muster lighthouse`: one RPC into the app's agent ops.
import type { ProjectToolAgentOp } from '../../main/project-tool-data/project-tool-agent-op-names'
import { ProjectToolAgentInputError } from '../../main/project-tool-data/project-tool-agent-input'
import type { HandlerContext } from '../dispatch'
import { getOptionalStringFlag } from '../flags'
import { RuntimeClientError, type RuntimeRpcSuccess } from '../runtime-client'
import { getOptionalWorktreeSelector } from '../selectors'
import type { RuntimeWorktreeRecord } from '../../shared/runtime-types'

export type ProjectToolResult = Record<string, unknown>

async function callerWorktreeId(ctx: HandlerContext): Promise<string | null> {
  const selector = await getOptionalWorktreeSelector(ctx.flags, 'worktree', ctx.cwd, ctx.client)
  if (!selector) {
    if (ctx.client.isRemote) {
      throw new RuntimeClientError(
        'invalid_argument',
        'Remote runtimes need --worktree because this cwd cannot identify a server workspace.'
      )
    }
    // Set by Muster in every terminal it starts; the app falls back to cwd without it.
    return process.env.ORCA_WORKTREE_ID || null
  }
  if (selector.startsWith('id:')) {
    return selector.slice(3)
  }
  const shown = await ctx.client.call<{ worktree: RuntimeWorktreeRecord }>('worktree.show', {
    worktree: selector
  })
  return shown.result.worktree.id
}

/** Turns local validation errors into the CLI's own argument errors. */
export function asCliInput<T>(read: () => T): T {
  try {
    return read()
  } catch (error) {
    if (error instanceof ProjectToolAgentInputError) {
      throw new RuntimeClientError('invalid_argument', error.message)
    }
    throw error
  }
}

export async function callProjectTool(
  ctx: HandlerContext,
  op: ProjectToolAgentOp,
  args: Record<string, unknown>,
  timeoutMs?: number
): Promise<RuntimeRpcSuccess<ProjectToolResult>> {
  return ctx.client.call<ProjectToolResult>(
    'projectTools.run',
    {
      op,
      args,
      cwd: ctx.cwd,
      worktreeId: (await callerWorktreeId(ctx)) ?? undefined,
      agent: getOptionalStringFlag(ctx.flags, 'author')
    },
    timeoutMs ? { timeoutMs } : undefined
  )
}

/** Flag text as JSON when it parses, else the text itself. */
export function jsonFlag(ctx: HandlerContext, name: string, objectOnly = false): unknown {
  const raw = getOptionalStringFlag(ctx.flags, name)
  if (raw === undefined) {
    return undefined
  }
  try {
    return JSON.parse(raw) as unknown
  } catch {
    if (objectOnly) {
      throw new RuntimeClientError('invalid_argument', `--${name} must be a JSON object.`)
    }
    return raw
  }
}
