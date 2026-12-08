// The GUI side of the MCP task draft tools; arguments arrive from the site bridge.
import { dropBlankLineBeforeLists } from '../../shared/activecollab-list-lead-in'
import type { ActiveCollabTaskUpdate } from '../../shared/activecollab-types'
import type { TaskDraft, TaskDraftFields, TaskDraftSource } from '../../shared/task-draft-types'
import { AgentDraftError } from '../comment-drafts/agent-comment-draft-files'
import { InvalidRequestError, taskUpdate } from '../ipc/activecollab-argument-validation'
import {
  NO_RELEASE_QUEUE,
  queuedDraftLookup,
  releasesAt,
  type DraftReleaseAccess
} from '../comment-drafts/draft-release-access'
import type { TaskDraftStore } from './task-draft-store'

export const TASK_DRAFT_TOOL_OPS = [
  'queue_task',
  'list_tasks',
  'amend_task',
  'discard_task'
] as const
export type TaskDraftToolOp = (typeof TASK_DRAFT_TOOL_OPS)[number]

export function isTaskDraftToolOp(value: unknown): value is TaskDraftToolOp {
  return (TASK_DRAFT_TOOL_OPS as readonly unknown[]).includes(value)
}

/** A list name the agent gave, or the names to pick from when none matches. */
export type TaskListLookup = (
  projectId: number,
  name: string
) => Promise<{ id: number } | { names: string[] }>

export type TaskDraftToolDeps = {
  store: TaskDraftStore
  findTaskList: TaskListLookup
  /** Absent in tests: nothing is queued. */
  release?: DraftReleaseAccess
}

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/

function positiveInt(value: unknown, key: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) {
    throw new TypeError(`${key} must be a positive whole number.`)
  }
  return value
}

function day(value: unknown, key: string): number | null {
  if (value === null || value === '') {
    return null
  }
  const match = typeof value === 'string' ? DATE.exec(value) : null
  if (!match) {
    throw new TypeError(`${key} must be YYYY-MM-DD or null.`)
  }
  // Local midnight: the app anchors task dates to local calendar days (acDateForWrite reads them so).
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])).getTime()
}

function isoDay(ms: number | null): string | null {
  if (ms === null) {
    return null
  }
  const date = new Date(ms)
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function paths(args: Record<string, unknown>): string[] | undefined {
  const value = args.attachments
  if (value === undefined) {
    return undefined
  }
  if (!Array.isArray(value) || !value.every((p) => typeof p === 'string' && p)) {
    throw new TypeError('attachments must be a list of file paths.')
  }
  return value as string[]
}

async function taskListId(
  deps: TaskDraftToolDeps,
  projectId: number,
  value: unknown
): Promise<number | null | undefined> {
  if (value === undefined || value === null) {
    return value
  }
  if (typeof value === 'number' || (typeof value === 'string' && /^\d+$/.test(value.trim()))) {
    return positiveInt(Number(value), 'task_list')
  }
  if (typeof value !== 'string' || !value.trim()) {
    throw new TypeError('task_list must be a task list id or name.')
  }
  const found = await deps.findTaskList(projectId, value.trim())
  if ('id' in found) {
    return found.id
  }
  throw new TypeError(
    `No task list named "${value.trim()}". Lists in this project: ${found.names.join(', ') || 'none'}.`
  )
}

// Field rules come from taskUpdate, so a draft can't hold what acCreateTask would refuse.
async function fields(
  deps: TaskDraftToolDeps,
  projectId: number,
  args: Record<string, unknown>
): Promise<Partial<TaskDraftFields>> {
  const raw: Record<string, unknown> = {
    name: args.name,
    bodyHtml:
      typeof args.body_html === 'string'
        ? dropBlankLineBeforeLists(args.body_html)
        : args.body_html,
    assigneeId: args.assignee_id,
    labelNames: args.labels,
    startOn: args.start_on === undefined ? undefined : day(args.start_on, 'start_on'),
    dueOn: args.due_on === undefined ? undefined : day(args.due_on, 'due_on'),
    isHiddenFromClients: args.hidden_from_clients
  }
  // taskUpdate refuses an empty update, but an amend may change only the list or the files.
  const given = Object.values(raw).some((v) => v !== undefined)
  const checked: ActiveCollabTaskUpdate = given ? taskUpdate(raw) : {}
  const out: Partial<TaskDraftFields> = {
    name: checked.name?.trim(),
    bodyHtml: checked.bodyHtml,
    assigneeId: checked.assigneeId,
    labelNames: checked.labelNames,
    startOn: checked.startOn,
    dueOn: checked.dueOn,
    hiddenFromClients: checked.isHiddenFromClients,
    taskListId: await taskListId(deps, projectId, args.task_list)
  }
  return Object.fromEntries(
    Object.entries(out).filter(([, v]) => v !== undefined)
  ) as Partial<TaskDraftFields>
}

function summary(draft: TaskDraft): Record<string, unknown> {
  return {
    id: draft.id,
    number: draft.number,
    project_id: draft.projectId,
    name: draft.name,
    task_list_id: draft.taskListId,
    assignee_id: draft.assigneeId,
    labels: draft.labelNames,
    start_on: isoDay(draft.startOn),
    due_on: isoDay(draft.dueOn),
    hidden_from_clients: draft.hiddenFromClients,
    status: draft.status,
    created_task_id: draft.createdTaskId,
    version: draft.version,
    edited_by: draft.editedBy,
    attachments: draft.attachments.map((f) => ({
      name: f.name,
      added_by: f.addedBy === 'bot' ? 'agent' : 'user'
    })),
    body_html: draft.bodyHtml
  }
}

async function queue(
  deps: TaskDraftToolDeps,
  args: Record<string, unknown>,
  source: TaskDraftSource
): Promise<unknown> {
  const projectId = positiveInt(args.project_id, 'project_id')
  if (typeof args.name !== 'string' || !args.name.trim()) {
    throw new TypeError('name is required.')
  }
  const picked = await fields(deps, projectId, args)
  const draft = deps.store.queue({
    projectId,
    fields: { ...picked, name: picked.name ?? args.name.trim() },
    attachments: paths(args),
    source
  })
  return {
    ...summary(draft),
    message: `Queued as task draft #${draft.number}. To change it, call amend_task_draft with this id; queuing again makes a second draft. The user reviews and creates it in Muster; you cannot create it.`
  }
}

/** A bot sees and amends only its own drafts; coding agents share one view. */
function visibleTo(draft: TaskDraft, source: TaskDraftSource): boolean {
  return (
    source.kind !== 'bot' || (draft.source.kind === 'bot' && draft.source.botId === source.botId)
  )
}

function draftRef(args: Record<string, unknown>): string {
  const ref = args.draft
  if ((typeof ref !== 'string' || !ref.trim()) && typeof ref !== 'number') {
    throw new TypeError('draft must be a task draft id or its waiting number.')
  }
  return String(ref).trim()
}

function findWaiting(
  deps: TaskDraftToolDeps,
  ref: string,
  source: TaskDraftSource
): TaskDraft | undefined {
  return deps.store
    .list('waiting')
    .filter((d) => visibleTo(d, source))
    .find((d) => d.id === ref || `${d.number}` === ref.replace('#', ''))
}

function discard(
  deps: TaskDraftToolDeps,
  args: Record<string, unknown>,
  source: TaskDraftSource
): unknown {
  const ref = draftRef(args)
  const target = findWaiting(deps, ref, source)
  if (!target) {
    throw new TypeError(
      `${source.kind === 'bot' ? 'You have' : 'There is'} no waiting task draft ${ref}. Call list_task_drafts for the ids.`
    )
  }
  const release = deps.release ?? NO_RELEASE_QUEUE
  const hit = queuedDraftLookup(release)(target.id)
  // Cancelled first, so the queue never creates a task from a draft that is gone.
  if (hit) {
    release.cancel(target.id)
  }
  const result = deps.store.discard(target.id)
  if (!result.ok) {
    throw new TypeError(
      'message' in result ? result.message : `Task draft ${ref} could not be discarded.`
    )
  }
  const notes = [
    target.editedBy === 'user' ? ' The user had edited it.' : '',
    hit ? ` It was queued to be created at ${releasesAt(hit.entry)} and will not be now.` : ''
  ].join('')
  return {
    ...summary(result.value),
    message: `Discarded task draft #${target.number} "${target.name}".${notes}`
  }
}

async function amend(
  deps: TaskDraftToolDeps,
  args: Record<string, unknown>,
  source: TaskDraftSource
): Promise<unknown> {
  const ref = draftRef(args)
  const current = findWaiting(deps, ref, source)
  if (!current && source.kind === 'bot') {
    throw new TypeError(
      `You have no waiting task draft ${ref}. Call list_task_drafts for your drafts and their ids.`
    )
  }
  const picked = await fields(deps, current?.projectId ?? 0, args)
  const draft = deps.store.amend({
    draft: current?.id ?? ref,
    fields: picked,
    note: typeof args.note === 'string' ? args.note : undefined,
    baseVersion: Number.isInteger(args.base_version) ? Number(args.base_version) : undefined,
    attachments: paths(args),
    source
  })
  return {
    ...summary(draft),
    message: `Task draft #${draft.number} is now version ${draft.version}.`
  }
}

export async function runTaskDraftToolOp(
  deps: TaskDraftToolDeps,
  op: TaskDraftToolOp,
  args: Record<string, unknown>,
  source: TaskDraftSource
): Promise<unknown> {
  try {
    if (op === 'queue_task') {
      return await queue(deps, args, source)
    }
    if (op === 'amend_task') {
      return await amend(deps, args, source)
    }
    if (op === 'discard_task') {
      return discard(deps, args, source)
    }
    const projectId = typeof args.project_id === 'number' ? args.project_id : null
    const drafts = deps.store.list(args.status === 'all' ? 'all' : 'waiting')
    return {
      drafts: drafts
        .filter((d) => visibleTo(d, source) && (projectId === null || d.projectId === projectId))
        .map(summary)
    }
  } catch (error) {
    if (error instanceof AgentDraftError || error instanceof InvalidRequestError) {
      throw new TypeError(error.message)
    }
    throw error
  }
}
