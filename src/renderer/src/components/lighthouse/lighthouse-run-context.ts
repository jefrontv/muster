// The open run's ids and a cached audit-detail loader for every expandable audit row.
import { createContext, useContext, useMemo } from 'react'
import type { LighthouseAuditDetail } from '../../../../shared/lighthouse-overview-types'
import type { ProjectToolDataResult } from '../../../../shared/project-tool-data-types'

export type LighthouseRunContextValue = {
  projectId: string
  runId: string
  loadAudit: (auditId: string) => Promise<ProjectToolDataResult<LighthouseAuditDetail>>
}

export const LighthouseRunContext = createContext<LighthouseRunContextValue | null>(null)

export function useLighthouseRun(): LighthouseRunContextValue | null {
  return useContext(LighthouseRunContext)
}

export function useLighthouseRunContextValue(
  projectId: string,
  runId: string
): LighthouseRunContextValue {
  return useMemo(() => {
    const cache = new Map<string, Promise<ProjectToolDataResult<LighthouseAuditDetail>>>()
    return {
      projectId,
      runId,
      loadAudit: (auditId) => {
        const cached = cache.get(auditId)
        if (cached) {
          return cached
        }
        const pending = window.api.lighthouse.audit(projectId, runId, auditId).then((result) => {
          // Failures are retried on the next expand.
          if (!result.ok) {
            cache.delete(auditId)
          }
          return result
        })
        cache.set(auditId, pending)
        return pending
      }
    }
  }, [projectId, runId])
}
