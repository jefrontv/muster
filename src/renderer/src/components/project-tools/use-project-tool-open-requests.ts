// Opens the Requests and Lighthouse tabs that agents ask for through the main process.
import { useEffect } from 'react'
import { useAppStore } from '@/store'

export function useProjectToolOpenRequests(): void {
  useEffect(
    () =>
      window.api.projectToolData.onOpenTab((request) => {
        const state = useAppStore.getState()
        if (request.kind === 'requests') {
          state.openRequestTab(request.worktreeId, {
            requestId: request.requestId,
            autoSend: request.autoSend
          })
          return
        }
        state.openLighthouseTab(request.worktreeId, { runId: request.runId, url: request.url })
      }),
    []
  )
}
