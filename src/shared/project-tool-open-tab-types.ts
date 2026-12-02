// Main asks the renderer to open a Requests or Lighthouse tab, e.g. for an agent's demo.
export const PROJECT_TOOL_OPEN_TAB_CHANNEL = 'projectTools:openTab'

export type ProjectToolOpenTabRequest = {
  worktreeId: string
  kind: 'requests' | 'lighthouse'
  requestId?: string
  autoSend?: boolean
  /** Makes this the project's active environment before the tab opens (and sends). */
  environment?: { projectId: string; id: string }
  runId?: string
  url?: string
}
