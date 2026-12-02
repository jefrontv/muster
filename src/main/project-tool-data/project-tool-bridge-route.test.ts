import { describe, expect, it, vi } from 'vitest'
import { ProjectToolAgentInputError } from '../../shared/project-tool-agent-input'
import { answerProjectToolBridgeRoute } from './project-tool-bridge-route'

const SOURCE = { cwd: '/work/site', agent: 'codex', worktreeId: 'site::/work/site' }

async function answer(body: Record<string, unknown>, run?: () => Promise<unknown>) {
  const reply = vi.fn()
  await answerProjectToolBridgeRoute(body, reply, run ? { onProjectToolOp: run } : {})
  return reply.mock.calls[0]
}

describe('answerProjectToolBridgeRoute', () => {
  it('runs a known op with the caller as source', async () => {
    const run = vi.fn(() => Promise.resolve({ runs: [] }))
    expect(
      await answer({ op: 'list_lighthouse_runs', args: { url: 'x' }, source: SOURCE }, run)
    ).toEqual([200, { value: { runs: [] } }])
    expect(run).toHaveBeenCalledWith('list_lighthouse_runs', { url: 'x' }, SOURCE)
  })

  it('refuses unknown ops, a missing source, and builds without the feature', async () => {
    const run = vi.fn(() => Promise.resolve(null))
    expect((await answer({ op: 'delete_everything', source: SOURCE }, run))[0]).toBe(400)
    expect((await answer({ op: 'open_request' }, run))[0]).toBe(400)
    expect((await answer({ op: 'open_request', source: SOURCE }))[0]).toBe(501)
    expect(run).not.toHaveBeenCalled()
  })

  it('turns bad arguments into 400s and other failures into 500s', async () => {
    const bad = () => Promise.reject(new ProjectToolAgentInputError("'url' is required."))
    expect(await answer({ op: 'open_request', source: SOURCE }, bad)).toEqual([
      400,
      { error: "'url' is required." }
    ])
    const broken = () => Promise.reject(new Error('disk full'))
    expect((await answer({ op: 'open_request', source: SOURCE }, broken))[0]).toBe(500)
  })
})
