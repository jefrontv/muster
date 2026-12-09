// Wire types for `annotate_plan`: an agent opens a plan in Muster, a person marks it up, and the
// result comes back as the tool's return value.
//
// These live in shared/ because the same shapes cross three boundaries — the MCP process (over the
// site bridge), main, and the renderer (over IPC) — and a second definition would drift.

/** What the reviewer decided. Drives the agent's next move, so it is not inferred from the notes. */
export type PlanAnnotationDecision =
  /** Revise and come back. */
  | 'annotated'
  /** Proceed as written. */
  | 'approved'
  /** Proceed, with non-blocking guidance attached. */
  | 'approved_with_notes'
  /** Closed without feedback, or timed out. */
  | 'dismissed'

export type PlanAnnotationKind =
  | 'comment'
  | 'delete'
  | 'looks_good'
  /** Applies to the whole document; carries no quote or line range. */
  | 'global'

export type PlanAnnotation = {
  kind: PlanAnnotationKind
  /**
   * The exact text the note is attached to.
   *
   * Why this and not just lines: line numbers move the moment the plan is rewritten between
   * rounds, so the quote is the durable anchor and the range is a hint for rendering.
   */
  quote: string
  startLine: number
  endLine: number
  body: string
  /**
   * Absolute paths to images the reviewer attached.
   *
   * Paths rather than inline data: the agent can read a file, and a screenshot base64'd into a
   * tool result would swamp its context for no gain.
   */
  attachments?: string[]
}

export type PlanAnnotationEdits = {
  unifiedDiff: string
  /** True when the reviewer saved the edit to disk, so the agent must not re-apply it. */
  appliedToDisk: boolean
}

/** What the modal sends back, and — once `feedback` is rendered — what the tool returns. */
export type PlanAnnotationResult = {
  decision: PlanAnnotationDecision
  annotations: PlanAnnotation[]
  edits?: PlanAnnotationEdits
  /** Set when the decision was not the reviewer's, e.g. `timeout`. */
  reason?: string
  /** The Pages page this review lives on, when it was saved to Pages. */
  pageId?: string
}

/** A page in a project's Pages that a review is shown on. */
export type PlanReviewPageRef = { scopeKey: string; pageId: string }

/** Main → renderer. Carries content, never a path the renderer might not be able to read. */
export type PlanAnnotationRequest = {
  requestId: string
  /** Absent when the agent passed the plan inline rather than writing it to disk. */
  planPath: string | null
  title: string
  content: string
  /** The agent that asked for the review, from the MCP handshake. Null when it did not say. */
  agent: string | null
  /** The site or checkout the plan is about, so a review is not read out of context. */
  project: string | null
  /** The agent's working folder, so the review can open in that project's tab. */
  cwd?: string | null
  /** Set when the review is shown on a Pages page: the agent asked for one, or Muster saved it. */
  page?: PlanReviewPageRef | null
  /** Pages folder (id or slash path) a saved review goes in; absent means "Plans". */
  pagesFolder?: string | null
  /** True when the agent asked to review that page, so the page is the plan itself. */
  pageIsSource?: boolean
  /** When main queued this round; page comments made after it are this round's notes. */
  openedAt?: number
  /** 1 on first review of this plan, incrementing while the agent revises it. */
  round: number
  /** Previous round's content, so the modal can show what changed. Null on round 1. */
  previousContent: string | null
}

/**
 * What a caller supplies to open a review.
 *
 * `round` and `previousContent` are optional because the queue owns the round counter: the MCP
 * tool and the agent-hooks routes review the same plan paths, and one owner keeps the numbering
 * and the round diff honest whichever transport opened the review.
 */
export type PlanAnnotationOpenInput = Omit<
  PlanAnnotationRequest,
  'requestId' | 'round' | 'previousContent'
> & {
  round?: number
  previousContent?: string | null
}

/** How a window placed a review: shown in the popup, a tab or a page, or held behind its lane's front. */
export type PlanReviewPlacementKind = 'dialog' | 'tab' | 'page' | 'held'

/** Renderer → main, per review: drives that review's timer and the queue depth agents see. */
export type PlanAnnotationPlacementReport = {
  requestId: string
  onScreen: boolean
  placement: PlanReviewPlacementKind
  /** Lane key from plan-review-lane-key.ts. */
  lane: string
  /** Reviews ahead of this one in its lane; 0 for a lane front. */
  ahead: number
  /** For a held review, the lane front it waits behind. */
  heldBehind?: string | null
}
