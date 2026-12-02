// Keeps a Requests tab's unsaved draft and last response while the tab is hidden.
import type { RequestSendResult } from '../../../../shared/requests-types'
import type { RequestDraft } from './request-draft'

export type RequestTabSession = {
  draft: RequestDraft
  /** The saved request the draft was loaded from. */
  loadedRequestId: string | null
  response: RequestSendResult | null
  /** The draft last opened from history or sent; while the draft is still it, nothing is lost by replacing it. */
  cleanDraft?: RequestDraft | null
}

const MAX_SESSIONS = 50
const sessions = new Map<string, RequestTabSession>()
// An agent's response waiting for its tab to load the request, so the tab shows it without resending.
const pendingResponses = new Map<string, RequestSendResult>()

export function setPendingRequestResponse(fileId: string, response: RequestSendResult): void {
  pendingResponses.set(fileId, response)
}

export function takePendingRequestResponse(fileId: string): RequestSendResult | null {
  const response = pendingResponses.get(fileId) ?? null
  pendingResponses.delete(fileId)
  return response
}

export function readRequestTabSession(fileId: string): RequestTabSession | null {
  return sessions.get(fileId) ?? null
}

export function writeRequestTabSession(fileId: string, session: RequestTabSession): void {
  sessions.delete(fileId)
  sessions.set(fileId, session)
  if (sessions.size > MAX_SESSIONS) {
    const oldest = sessions.keys().next().value
    if (oldest !== undefined) {
      sessions.delete(oldest)
    }
  }
}

/** Another unsaved Requests tab whose draft can be replaced without losing typing. */
export function findReusableRequestTab(
  tabs: readonly {
    id: string
    worktreeId: string
    toolTab?: { kind: string; requestId?: string }
  }[],
  worktreeId: string,
  exceptId: string,
  isBlank: (draft: RequestDraft) => boolean
): string | null {
  for (const tab of tabs) {
    if (
      tab.id === exceptId ||
      tab.worktreeId !== worktreeId ||
      tab.toolTab?.kind !== 'requests' ||
      tab.toolTab.requestId
    ) {
      continue
    }
    const session = sessions.get(tab.id)
    if (!session || session.draft === session.cleanDraft || isBlank(session.draft)) {
      return tab.id
    }
  }
  return null
}

const ENVIRONMENT_KEY = 'muster.requests.environment.'
/** Fired on window when a project's active environment changes, so open tabs follow it. */
export const ACTIVE_ENVIRONMENT_EVENT = 'muster:requests-environment'

/** The environment last picked for a project, remembered on this computer. */
export function readActiveEnvironmentId(projectId: string | null): string | null {
  if (!projectId) {
    return null
  }
  try {
    return window.localStorage.getItem(ENVIRONMENT_KEY + projectId)
  } catch {
    return null
  }
}

export function writeActiveEnvironmentId(projectId: string | null, id: string | null): void {
  if (!projectId) {
    return
  }
  try {
    if (id) {
      window.localStorage.setItem(ENVIRONMENT_KEY + projectId, id)
    } else {
      window.localStorage.removeItem(ENVIRONMENT_KEY + projectId)
    }
  } catch {
    // Storage can be unavailable; the picker then just starts empty.
  }
  window.dispatchEvent(new CustomEvent(ACTIVE_ENVIRONMENT_EVENT, { detail: { projectId, id } }))
}
