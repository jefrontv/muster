// Messages between the main process and the Lighthouse utility process.
import type { LighthouseProgressPhase } from '../../shared/lighthouse-api-types'
import type { LighthouseRunOptions } from '../../shared/lighthouse-types'

export type LighthouseWorkerRequest =
  | { type: 'run'; options: LighthouseRunOptions }
  | { type: 'cancel' }

export type LighthouseWorkerReply =
  | { type: 'phase'; phase: LighthouseProgressPhase; message: string }
  | { type: 'browser'; pid: number }
  | { type: 'done'; json: string; html: string }
  | { type: 'failed'; message: string }
