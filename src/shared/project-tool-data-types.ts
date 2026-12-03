// Per-project records for the Requests and Lighthouse tabs, kept in Muster's app data.
import type { LighthouseNote, LighthouseRunRecord, LighthouseSummary } from './lighthouse-types'
import type {
  RequestEnvironment,
  RequestFolder,
  RequestHistoryEntry,
  SavedRequest
} from './requests-types'

export type ProjectToolDataRecordMap = {
  requests: SavedRequest
  'request-folders': RequestFolder
  'request-environments': RequestEnvironment
  'request-history': RequestHistoryEntry
  'lighthouse-runs': LighthouseRunRecord
  'lighthouse-notes': LighthouseNote
  'lighthouse-summaries': LighthouseSummary
}

export type ProjectToolDataCollection = keyof ProjectToolDataRecordMap

export const PROJECT_TOOL_DATA_COLLECTIONS: readonly ProjectToolDataCollection[] = [
  'requests',
  'request-folders',
  'request-environments',
  'request-history',
  'lighthouse-runs',
  'lighthouse-notes',
  'lighthouse-summaries'
]

export function isProjectToolDataCollection(value: unknown): value is ProjectToolDataCollection {
  return (
    typeof value === 'string' &&
    (PROJECT_TOOL_DATA_COLLECTIONS as readonly string[]).includes(value)
  )
}

/** A record to save; without an id the store assigns one. */
export type ProjectToolDataInput<C extends ProjectToolDataCollection> = Omit<
  ProjectToolDataRecordMap[C],
  'id'
> & { id?: string }

export type ProjectToolDataChange = {
  projectId: string
  collection: ProjectToolDataCollection
  id: string
  kind: 'saved' | 'deleted'
}

export type ProjectToolDataErrorCode = 'invalid' | 'not_found' | 'too_large' | 'error'

export type ProjectToolDataResult<T> =
  | { ok: true; value: T }
  | { ok: false; code: ProjectToolDataErrorCode; message: string }

export const PROJECT_TOOL_DATA_LIMITS = {
  /** Serialized size of one record. */
  recordBytes: 512 * 1024,
  recordsPerCollection: 5000,
  /** Oldest entries drop off past this. */
  requestHistory: 200,
  /** One stored file, e.g. a Lighthouse JSON report. */
  fileBytes: 32 * 1024 * 1024
} as const
