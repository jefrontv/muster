import type { RequestSendResult } from './requests-types'

// Main asks the renderer to open a Requests or Lighthouse tab, e.g. for an agent's demo.
export const PROJECT_TOOL_OPEN_TAB_CHANNEL = 'projectTools:openTab'

export type ProjectToolOpenTabRequest = {
  worktreeId: string
  kind: 'requests' | 'lighthouse'
  requestId?: string
  autoSend?: boolean
  /** What the agent's send got back, shown in the tab instead of sending again. */
  response?: RequestSendResult
  /** Makes this the project's active environment before the tab opens (and sends). */
  environment?: { projectId: string; id: string }
  runId?: string
  url?: string
  /** Tab title, so a background tab is named before the user opens it. */
  label?: string
}
