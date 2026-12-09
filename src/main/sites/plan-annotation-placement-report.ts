// Checks a window's per-review placement report before it touches that review's timer.
import type {
  PlanAnnotationPlacementReport,
  PlanReviewPlacementKind
} from '../../shared/plan-annotation-types'

const PLACEMENTS: readonly PlanReviewPlacementKind[] = ['dialog', 'tab', 'page', 'held']

/** Ids and lane keys are short; a bound keeps junk out of the queue. */
const MAX_KEY_LENGTH = 512

function isKey(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= MAX_KEY_LENGTH
}

/** The report, or null when it is malformed. */
export function parsePlanAnnotationPlacementReport(
  value: unknown
): PlanAnnotationPlacementReport | null {
  if (typeof value !== 'object' || value === null) {
    return null
  }
  const raw = value as Record<string, unknown>
  const placement = PLACEMENTS.find((kind) => kind === raw.placement)
  const { requestId, onScreen, lane, ahead } = raw
  if (!isKey(requestId) || typeof onScreen !== 'boolean' || !placement) {
    return null
  }
  // An empty lane is allowed: a window that does not assign lanes still reports placement.
  if (typeof lane !== 'string' || lane.length > MAX_KEY_LENGTH) {
    return null
  }
  if (typeof ahead !== 'number' || !Number.isSafeInteger(ahead) || ahead < 0) {
    return null
  }
  if (placement !== 'held') {
    return { requestId, onScreen, placement, lane, ahead }
  }
  // Held needs the front it waits behind, or nothing would ever release it.
  const { heldBehind } = raw
  if (!isKey(heldBehind) || heldBehind === requestId) {
    return null
  }
  return { requestId, onScreen, placement, lane, ahead, heldBehind }
}
