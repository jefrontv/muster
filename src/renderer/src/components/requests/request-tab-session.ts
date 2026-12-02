// Keeps a Requests tab's unsaved draft and last response while the tab is hidden.
import type { RequestSendResult } from '../../../../shared/requests-types'
import type { RequestDraft } from './request-draft'

export type RequestTabSession = {
  draft: RequestDraft
  /** The saved request the draft was loaded from. */
  loadedRequestId: string | null
  response: RequestSendResult | null
}

const MAX_SESSIONS = 50
const sessions = new Map<string, RequestTabSession>()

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

const ENVIRONMENT_KEY = 'muster.requests.environment.'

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
}
