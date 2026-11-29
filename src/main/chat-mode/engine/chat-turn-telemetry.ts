// Reported from live ingestion only: transcript hydration replays old `result` records through the
// same apply path, and those turns were already counted when they ran.

import type { ChatEngineTurn } from '../../../shared/chat-engine-types'
import { countBucket, durationBucket } from '../../../shared/telemetry-measures'
import { track } from '../../telemetry/client'
import type { ChatTurnOutcome } from './chat-engine'
import type { Rec } from './chat-engine-records'

type TurnResult = 'completed' | 'failed' | 'cancelled' | 'max_turns'

function resultOf(record: Rec): TurnResult {
  if (record.subtype === 'error_max_turns') {
    return 'max_turns'
  }
  return record.subtype === 'success' && record.is_error !== true ? 'completed' : 'failed'
}

export function trackChatTurnFinished(
  turn: ChatEngineTurn,
  outcome: ChatTurnOutcome,
  now: number
): void {
  const recorded = 'record' in outcome && typeof outcome.record.duration_ms === 'number'
  const durationMs = recorded ? (outcome.record.duration_ms as number) : now - turn.startedAt
  track('chat_turn_finished', {
    // Chat mode drives the Claude Code CLI only.
    engine: 'claude',
    result:
      'record' in outcome ? resultOf(outcome.record) : outcome.stopped ? 'cancelled' : 'failed',
    duration: durationBucket(durationMs),
    tool_calls: countBucket(turn.items.filter((item) => item.kind === 'tool').length)
  })
}
