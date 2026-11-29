import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ChatEngineTurn } from '../../../shared/chat-engine-types'

const { trackMock } = vi.hoisted(() => ({ trackMock: vi.fn() }))
vi.mock('../../telemetry/client', () => ({ track: trackMock }))

import { ChatEngine } from './chat-engine'
import { trackChatTurnFinished } from './chat-turn-telemetry'

function turn(overrides: Partial<ChatEngineTurn> = {}): ChatEngineTurn {
  return {
    id: 'turn-1',
    index: 0,
    user: null,
    items: [],
    status: 'running',
    startedAt: 1_000,
    endedAt: null,
    durationMs: null,
    costUsd: null,
    errorMessage: null,
    toolSummaries: [],
    ...overrides
  }
}

const RESULT = { type: 'result', subtype: 'success', duration_ms: 12_000, total_cost_usd: 0 }

describe('chat_turn_finished', () => {
  beforeEach(() => trackMock.mockReset())

  it('maps result subtypes and counts tool calls', () => {
    const tools = [{ kind: 'tool' }, { kind: 'tool' }, { kind: 'text' }] as ChatEngineTurn['items']
    trackChatTurnFinished(turn({ items: tools }), { record: RESULT }, 2_000)
    trackChatTurnFinished(turn(), { record: { ...RESULT, subtype: 'error_max_turns' } }, 2_000)
    trackChatTurnFinished(
      turn(),
      { record: { ...RESULT, subtype: 'error_during_execution' } },
      2_000
    )
    trackChatTurnFinished(turn(), { stopped: true }, 400_000)
    expect(trackMock.mock.calls.map(([, props]) => props)).toEqual([
      { engine: 'claude', result: 'completed', duration: '5to30s', tool_calls: '2to5' },
      { engine: 'claude', result: 'max_turns', duration: '5to30s', tool_calls: '0' },
      { engine: 'claude', result: 'failed', duration: '5to30s', tool_calls: '0' },
      { engine: 'claude', result: 'cancelled', duration: '2to10m', tool_calls: '0' }
    ])
  })

  it('fires once per live turn from the engine, not again on a later record', () => {
    const onTurnFinished = vi.fn()
    const engine = new ChatEngine({ now: () => 1_000, onTurnFinished })
    engine.userMessage('t1', { id: 'local-1', text: 'Hi', imageCount: 0, steer: false })
    engine.ingest('t1', RESULT)
    engine.ingest('t1', RESULT)
    expect(onTurnFinished).toHaveBeenCalledTimes(1)
    expect(onTurnFinished.mock.calls[0][1]).toEqual({ record: RESULT })
  })

  it('reports a turn the process exit cut short as stopped', () => {
    const onTurnFinished = vi.fn()
    const engine = new ChatEngine({ now: () => 1_000, onTurnFinished })
    const control = engine.attachProcess('t2', () => true)
    engine.userMessage('t2', { id: 'local-2', text: 'Go', imageCount: 0, steer: false })
    engine.processExited('t2', control, { stopping: true, error: null })
    expect(onTurnFinished).toHaveBeenCalledTimes(1)
    expect(onTurnFinished.mock.calls[0][1]).toEqual({ stopped: true })
  })
})
