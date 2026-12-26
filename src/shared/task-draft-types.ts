// ActiveCollab tasks an agent or bot queues for the user to review and create in Muster.
import type { ActiveCollabFailure } from './activecollab-api-types'
import type {
  AgentCommentDraftSource,
  BotsCommentDraftAttachment
} from './bots-comment-draft-types'

export const TASK_DRAFT_ID_PREFIX = 'task-draft-'

export type TaskDraftSource =
  | ({ kind: 'agent' } & AgentCommentDraftSource)
  | {
      kind: 'bot'
      botId: string
      botName: string
      threadId: string
      /** Where a relative attachment path starts; not stored. */
      cwd?: string
      /** Folders the bot may attach files from (Downloads is always allowed); not stored. */
      fileRoots?: string[]
    }

/** The fields that become the created task; they map one to one onto acCreateTask. */
export type TaskDraftFields = {
  name: string
  bodyHtml: string
  /** null = the project's default list. */
  taskListId: number | null
  assigneeId: number | null
  labelNames: string[]
  /** Epoch milliseconds. */
  startOn: number | null
  dueOn: number | null
  hiddenFromClients: boolean
}

export type TaskDraftStatus = 'waiting' | 'created' | 'discarded'

export type TaskDraft = TaskDraftFields & {
  id: string
  /** 1-based among waiting drafts, oldest first; null once created or discarded. */
  number: number | null
  source: TaskDraftSource
  projectId: number
  bodyText: string
  attachments: BotsCommentDraftAttachment[]
  status: TaskDraftStatus
  createdTaskId: number | null
  version: number
  editedBy: 'agent' | 'user'
  amendNote: string | null
  canUndo: boolean
  queuedAt: number
  createdAt: number
  updatedAt: number
}

/** A person's edit, checked against the version they opened. */
export type TaskDraftEdit = {
  id: string
  baseVersion: number
  fields: Partial<TaskDraftFields>
}

export type TaskDraftResult<T> =
  | { ok: true; value: T }
  | { ok: false; reason: 'conflict'; message: string; draft: TaskDraft }
  /** `maybe-created`: no answer came back, so a retry could make the task twice. */
  | { ok: false; reason: 'gone' | 'unavailable' | 'maybe-created' | 'error'; message: string }
  | { ok: false; reason: 'create-failed'; failure: ActiveCollabFailure }

export function taskDraftSourceName(source: TaskDraftSource): string {
  return source.kind === 'bot' ? source.botName : source.agent
}
