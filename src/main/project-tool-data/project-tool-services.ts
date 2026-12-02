// Main-process entry points for Requests and Lighthouse, registered by their owners so agent tools can call them.
import type { RequestSendInput } from '../../shared/requests-api-types'
import type { RequestSendResult } from '../../shared/requests-types'
import type { LighthouseStartInput } from '../../shared/lighthouse-api-types'
import type {
  LighthouseAuditDetail,
  LighthouseOverview
} from '../../shared/lighthouse-overview-types'
import type { LighthouseRunRecord } from '../../shared/lighthouse-types'
import type { ProjectToolDataResult } from '../../shared/project-tool-data-types'

export type ProjectToolServices = {
  sendRequest: (input: RequestSendInput) => Promise<RequestSendResult>
  startLighthouseRun: (
    input: LighthouseStartInput
  ) => Promise<ProjectToolDataResult<LighthouseRunRecord>>
  /** Resolves with the finished (or failed) record. */
  waitForLighthouseRun: (projectId: string, runId: string) => Promise<LighthouseRunRecord>
  lighthouseOverview: (
    projectId: string,
    runId: string
  ) => Promise<ProjectToolDataResult<LighthouseOverview>>
  lighthouseAudit: (
    projectId: string,
    runId: string,
    auditId: string
  ) => Promise<ProjectToolDataResult<LighthouseAuditDetail>>
}

let services: Partial<ProjectToolServices> = {}

export function registerProjectToolServices(partial: Partial<ProjectToolServices>): void {
  services = { ...services, ...partial }
}

export function projectToolService<K extends keyof ProjectToolServices>(
  name: K
): ProjectToolServices[K] {
  const service = services[name]
  if (!service) {
    throw new Error(`${name} is not available yet.`)
  }
  return service as ProjectToolServices[K]
}

export function resetProjectToolServicesForTests(): void {
  services = {}
}
