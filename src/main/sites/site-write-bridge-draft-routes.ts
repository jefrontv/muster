// The draft route on the site write bridge: MCP comment and task draft tools reach the GUI's stores here.
import { isAbsolute } from 'node:path'
import type { AgentCommentDraftSource } from '../../shared/bots-comment-draft-types'
import {
  isCommentDraftToolOp,
  type CommentDraftToolOp
} from '../comment-drafts/comment-draft-tool-ops'
import type { TaskDraftSource } from '../../shared/task-draft-types'
import { isTaskDraftToolOp, type TaskDraftToolOp } from '../task-drafts/task-draft-tool-ops'

export const DRAFT_BRIDGE_ROUTE = '/drafts/tool'

export type DraftBridgeCallbacks = {
  /** Absent = feature off. */
  onCommentDraftTool?: (
    op: CommentDraftToolOp,
    args: Record<string, unknown>,
    source: AgentCommentDraftSource
  ) => Promise<unknown>
  onTaskDraftTool?: (
    op: TaskDraftToolOp,
    args: Record<string, unknown>,
    source: TaskDraftSource
  ) => Promise<unknown>
}

type Reply = (status: number, payload: unknown) => void

type BotSource = Extract<TaskDraftSource, { kind: 'bot' }>
type Handler = (
  args: Record<string, unknown>,
  source: AgentCommentDraftSource,
  bot: BotSource | null
) => Promise<unknown>

const MAX_FILE_ROOTS = 20

/** Absolute folder paths only; anything else is dropped rather than trusted. */
function fileRootsOf(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return []
  }
  return value
    .filter(
      (root): root is string => typeof root === 'string' && root.length > 0 && root.length <= 4096
    )
    .filter((root) => isAbsolute(root))
    .slice(0, MAX_FILE_ROOTS)
}

/** Muster Bots forwards its bots' task draft calls here with the bot as `source.bot`. */
function botSourceOf(value: unknown, cwd: string): BotSource | null {
  const bot = value as Record<string, unknown> | undefined
  const id = (key: string): string | null =>
    typeof bot?.[key] === 'string' && bot[key] && (bot[key] as string).length <= 200
      ? (bot[key] as string)
      : null
  const botId = id('botId')
  const threadId = id('threadId')
  return botId && threadId
    ? {
        kind: 'bot',
        botId,
        botName: id('botName') ?? botId,
        threadId,
        cwd,
        fileRoots: fileRootsOf(bot?.roots)
      }
    : null
}

function handlerFor(op: unknown, callbacks: DraftBridgeCallbacks): Handler | string {
  if (isTaskDraftToolOp(op)) {
    const run = callbacks.onTaskDraftTool
    return run
      ? (args, source, bot) => run(op, args, bot ?? { kind: 'agent', ...source })
      : 'this build cannot queue task drafts'
  }
  if (isCommentDraftToolOp(op)) {
    const run = callbacks.onCommentDraftTool
    return run ? (args, source) => run(op, args, source) : 'this build cannot queue comment drafts'
  }
  return ''
}

export async function answerDraftBridgeRoute(
  body: Record<string, unknown>,
  reply: Reply,
  callbacks: DraftBridgeCallbacks
): Promise<void> {
  const handler = handlerFor(body.op, callbacks)
  if (typeof handler === 'string' && handler) {
    reply(501, { error: handler })
    return
  }
  const source = body.source as (Partial<AgentCommentDraftSource> & { bot?: unknown }) | undefined
  if (
    typeof handler === 'string' ||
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
  try {
    const optionalId = (value: unknown): string | null =>
      typeof value === 'string' && value && value.length <= 400 ? value : null
    const value = await handler(
      args,
      {
        cwd: source.cwd,
        agent: source.agent.slice(0, 80),
        worktreeId: optionalId(source.worktreeId),
        terminalHandle: optionalId(source.terminalHandle)
      },
      botSourceOf(source.bot, source.cwd)
    )
    reply(200, { value })
  } catch (error) {
    reply(error instanceof TypeError ? 400 : 500, {
      error: error instanceof Error ? error.message : String(error)
    })
  }
}
