import { describe, expect, it, vi } from 'vitest'
import { answerDraftBridgeRoute } from './site-write-bridge-draft-routes'

const agent = { cwd: '/repo', agent: 'codex' }

describe('the draft bridge route', () => {
  it('passes a task call from Muster Bots on with the bot as its source', async () => {
    const onTaskDraftTool = vi.fn(async () => 'queued')
    const reply = vi.fn()
    await answerDraftBridgeRoute(
      {
        op: 'queue_task',
        args: { name: 'A' },
        source: { ...agent, bot: { botId: 'bob', botName: 'Bob', threadId: 't1' } }
      },
      reply,
      { onTaskDraftTool }
    )
    expect(onTaskDraftTool).toHaveBeenCalledWith(
      'queue_task',
      { name: 'A' },
      { kind: 'bot', botId: 'bob', botName: 'Bob', threadId: 't1', cwd: '/repo', fileRoots: [] }
    )
    expect(reply).toHaveBeenCalledWith(200, { value: 'queued' })
  })

  it("keeps a bot's absolute file roots and drops anything else", async () => {
    const onTaskDraftTool = vi.fn(async () => null)
    const root = process.platform === 'win32' ? 'C:\\bots\\bob' : '/bots/bob'
    await answerDraftBridgeRoute(
      {
        op: 'discard_task',
        args: { draft: '1' },
        source: {
          ...agent,
          bot: { botId: 'bob', botName: 'Bob', threadId: 't1', roots: [root, 'relative', 7, ''] }
        }
      },
      vi.fn(),
      { onTaskDraftTool }
    )
    expect(onTaskDraftTool).toHaveBeenCalledWith(
      'discard_task',
      { draft: '1' },
      expect.objectContaining({ kind: 'bot', fileRoots: [root] })
    )
  })

  it('reads a call without a whole bot as the agent', async () => {
    const onTaskDraftTool = vi.fn(async () => null)
    await answerDraftBridgeRoute(
      { op: 'list_tasks', source: { ...agent, bot: { botId: 'bob' } } },
      vi.fn(),
      { onTaskDraftTool }
    )
    expect(onTaskDraftTool).toHaveBeenCalledWith(
      'list_tasks',
      {},
      {
        kind: 'agent',
        ...agent,
        worktreeId: null,
        terminalHandle: null
      }
    )
  })
})
