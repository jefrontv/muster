// Opens the tabs agents ask for in the background, with a dot, so the user's current tab stays put.
import { useEffect } from 'react'
import { useAppStore } from '@/store'
import { lighthouseTabLabel } from '../lighthouse/lighthouse-tab-label'
import {
  setPendingRequestResponse,
  writeActiveEnvironmentId
} from '../requests/request-tab-session'

export function useProjectToolOpenRequests(): void {
  useEffect(
    () =>
      window.api.projectToolData.onOpenTab((request) => {
        const state = useAppStore.getState()
        if (request.kind === 'requests') {
          if (request.environment) {
            writeActiveEnvironmentId(request.environment.projectId, request.environment.id)
          }
          const fileId = state.openRequestTab(request.worktreeId, {
            requestId: request.requestId,
            autoSend: request.autoSend,
            label: request.label,
            background: true
          })
          if (request.response) {
            setPendingRequestResponse(fileId, request.response)
          }
          return
        }
        state.openLighthouseTab(request.worktreeId, {
          runId: request.runId,
          url: request.url,
          label: request.url
            ? lighthouseTabLabel({ name: request.label, url: request.url })
            : request.label,
          background: true
        })
      }),
    []
  )
}
