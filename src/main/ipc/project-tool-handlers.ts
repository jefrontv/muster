// Requests and Lighthouse tabs: their records, sender and runner.
import type { Store } from '../persistence'
import { registerLighthouseHandlers } from './lighthouse'
import { registerProjectToolDataHandlers } from './project-tool-data'
import { registerRequestsHandlers } from './requests'

export function registerProjectToolHandlers(store: Store): void {
  registerProjectToolDataHandlers()
  registerLighthouseHandlers(store)
  registerRequestsHandlers(store)
}
