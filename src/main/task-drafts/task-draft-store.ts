// Task drafts agents and bots queue through Muster; nothing reaches ActiveCollab until the user creates it.
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import type { AgentCommentDraftSource } from '../../shared/bots-comment-draft-types'
import {
  TASK_DRAFT_ID_PREFIX,
  type TaskDraft,
  type TaskDraftEdit,
  type TaskDraftFields,
  type TaskDraftResult,
  type TaskDraftSource
} from '../../shared/task-draft-types'
import { AgentDraftError, createAgentDraftFiles } from '../comment-drafts/agent-comment-draft-files'
import { commentHtmlToText } from '../comment-drafts/comment-draft-html-text'
import { loadTaskDrafts, saveTaskDrafts, type StoredTaskDraft } from './task-draft-file'

export type TaskDraftQueueArgs = {
  projectId: number
  fields: Partial<TaskDraftFields> & { name: string }
  source: TaskDraftSource
  /** Replaces the agent's own files; undefined keeps every file. */
  attachments?: string[]
}

export type TaskDraftAmendArgs = {
  /** Draft id or waiting number. */
  draft: string
  fields: Partial<TaskDraftFields>
  /** The version the agent read; required once the user has edited the draft. */
  baseVersion?: number
  note?: string
  attachments?: string[]
  source: TaskDraftSource
}

export type TaskDraftStore = ReturnType<typeof createTaskDraftStore>

const GONE = {
  ok: false,
  reason: 'gone',
  message: 'This task draft was already created or discarded.'
} as const

const EMPTY_FIELDS: TaskDraftFields = {
  name: '',
  bodyHtml: '',
  taskListId: null,
  assigneeId: null,
  labelNames: [],
  startOn: null,
  dueOn: null,
  hiddenFromClients: false
}

const FIELD_KEYS = Object.keys(EMPTY_FIELDS) as (keyof TaskDraftFields)[]

function pickFields(draft: StoredTaskDraft): TaskDraftFields {
  return Object.fromEntries(FIELD_KEYS.map((key) => [key, draft[key]])) as TaskDraftFields
}

type FileOwner = { source: AgentCommentDraftSource; extraRoots: string[] }

// Agents attach from their cwd; bots from the folders the Bots server sends with each call.
function fileOwner(source: TaskDraftSource): FileOwner {
  if (source.kind !== 'bot') {
    return { source, extraRoots: [] }
  }
  const roots = source.fileRoots ?? []
  const cwd = source.cwd ?? roots[0]
  if (!cwd) {
    throw new AgentDraftError(
      'This Bots server does not say which folders you may attach from. Ask the person to update Muster.'
    )
  }
  return { source: { cwd, agent: source.botName }, extraRoots: roots }
}

// The bot's folders are per call, so the draft keeps only who queued it.
function storedSource(source: TaskDraftSource): TaskDraftSource {
  if (source.kind !== 'bot') {
    return source
  }
  const { cwd: _cwd, fileRoots: _roots, ...kept } = source
  return kept
}

export function createTaskDraftStore(options: {
  dataDir: string
  downloadsDir: string
  now?: () => number
}) {
  const now = options.now ?? Date.now
  const file = join(options.dataDir, 'task-drafts.json')
  const files = createAgentDraftFiles({
    filesRoot: join(options.dataDir, 'task-draft-files'),
    downloadsDir: options.downloadsDir
  })
  const listeners = new Set<() => void>()
  let drafts: StoredTaskDraft[] = loadTaskDrafts(file)

  function save(): void {
    drafts = saveTaskDrafts(file, drafts)
    for (const listener of listeners) {
      listener()
    }
  }

  const waitingOrdered = (): StoredTaskDraft[] =>
    drafts.filter((d) => d.status === 'waiting').sort((a, b) => a.queuedAt - b.queuedAt)

  function view(draft: StoredTaskDraft): TaskDraft {
    const { previous, ...rest } = draft
    const index = waitingOrdered().indexOf(draft)
    return { ...rest, number: index === -1 ? null : index + 1, canUndo: previous !== null }
  }

  const waiting = (id: string): StoredTaskDraft | undefined =>
    drafts.find((d) => d.id === id && d.status === 'waiting')

  function setFields(
    draft: StoredTaskDraft,
    fields: Partial<TaskDraftFields>,
    editedBy: 'agent' | 'user'
  ): void {
    draft.previous = { ...pickFields(draft), bodyText: draft.bodyText }
    Object.assign(draft, fields)
    if (fields.bodyHtml !== undefined) {
      draft.bodyText = commentHtmlToText(fields.bodyHtml)
    }
    draft.version += 1
    draft.editedBy = editedBy
    draft.updatedAt = now()
  }

  function replaceAgentFiles(
    draft: StoredTaskDraft,
    paths: string[],
    source: TaskDraftSource
  ): void {
    const owner = fileOwner(source)
    const checked = paths.map((path) => files.checkAgentPath(path, owner.source, owner.extraRoots))
    const removed = draft.attachments.filter((f) => f.addedBy === 'bot')
    const keep = draft.attachments.filter((f) => f.addedBy === 'user')
    draft.attachments = files.copyIn(draft.id, checked, 'bot', keep)
    files.drop(draft.id, removed)
  }

  function resolveRef(ref: string): StoredTaskDraft {
    const byNumber = /^#?\d+$/.test(ref)
      ? waitingOrdered()[Number(ref.replace('#', '')) - 1]
      : undefined
    const draft = drafts.find((d) => d.id === ref) ?? byNumber
    if (!draft) {
      throw new AgentDraftError(`No task draft matches ${ref}. Call list_task_drafts for the ids.`)
    }
    if (draft.status !== 'waiting') {
      throw new AgentDraftError(`Task draft ${ref} was already ${draft.status}.`)
    }
    return draft
  }

  /** Runs a person's change on a waiting draft and saves it. */
  function onWaiting(
    id: string,
    change: (draft: StoredTaskDraft) => TaskDraftResult<TaskDraft> | undefined
  ): TaskDraftResult<TaskDraft> {
    const draft = waiting(id)
    if (!draft) {
      return GONE
    }
    try {
      const failed = change(draft)
      if (failed) {
        return failed
      }
    } catch (error) {
      return { ok: false, reason: 'error', message: (error as Error).message }
    }
    save()
    return { ok: true, value: view(draft) }
  }

  return {
    onChanged(listener: () => void): () => void {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    get: (id: string): TaskDraft | null => {
      const draft = drafts.find((d) => d.id === id)
      return draft ? view(draft) : null
    },
    // Every call is a new draft, so two tasks with the same name never merge; amend changes one.
    queue(args: TaskDraftQueueArgs): TaskDraft {
      const at = now()
      const id = `${TASK_DRAFT_ID_PREFIX}${randomUUID()}`
      const attachments = args.attachments?.length
        ? files.copyIn(
            id,
            args.attachments.map((path) => {
              const owner = fileOwner(args.source)
              return files.checkAgentPath(path, owner.source, owner.extraRoots)
            }),
            'bot',
            []
          )
        : []
      const fields = { ...EMPTY_FIELDS, ...args.fields }
      const draft: StoredTaskDraft = {
        ...fields,
        id,
        source: storedSource(args.source),
        projectId: args.projectId,
        bodyText: commentHtmlToText(fields.bodyHtml),
        attachments,
        status: 'waiting',
        createdTaskId: null,
        version: 1,
        editedBy: 'agent',
        amendNote: null,
        queuedAt: at,
        createdAt: at,
        updatedAt: at,
        previous: null
      }
      drafts.push(draft)
      save()
      return view(draft)
    },
    amend(args: TaskDraftAmendArgs): TaskDraft {
      const draft = resolveRef(args.draft)
      // Rewriting from an older copy would silently drop the user's own edits.
      const userEdited = draft.editedBy === 'user'
      if ((userEdited || args.baseVersion !== undefined) && args.baseVersion !== draft.version) {
        throw new AgentDraftError(
          `${userEdited ? 'The user edited' : 'Someone changed'} task draft #${view(draft).number ?? '?'} since you last read it (now version ${draft.version}). Call list_task_drafts, start from its current fields, keep the user's changes, and pass base_version: ${draft.version}.`
        )
      }
      setFields(draft, args.fields, 'agent')
      draft.amendNote = args.note?.trim() || null
      if (args.attachments) {
        replaceAgentFiles(draft, args.attachments, args.source)
      }
      save()
      return view(draft)
    },
    list(status: 'waiting' | 'all' = 'waiting'): TaskDraft[] {
      const open = waitingOrdered().map(view)
      if (status === 'waiting') {
        return open
      }
      const closed = drafts
        .filter((d) => d.status !== 'waiting')
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .map(view)
      return [...open, ...closed]
    },
    update: (edit: TaskDraftEdit): TaskDraftResult<TaskDraft> =>
      onWaiting(edit.id, (draft) => {
        if (draft.version !== edit.baseVersion) {
          return {
            ok: false,
            reason: 'conflict',
            message: 'The agent changed this task draft while you were editing.',
            draft: view(draft)
          }
        }
        if (edit.fields.name !== undefined && !edit.fields.name.trim()) {
          return { ok: false, reason: 'error', message: 'A task needs a name.' }
        }
        setFields(draft, edit.fields, 'user')
        return undefined
      }),
    markCreated: (id: string, taskId: number): TaskDraftResult<TaskDraft> =>
      onWaiting(id, (draft) => {
        draft.status = 'created'
        draft.createdTaskId = taskId
        draft.updatedAt = now()
        files.removeAll(draft.id)
        draft.attachments = []
      }),
    discard: (id: string): TaskDraftResult<TaskDraft> =>
      onWaiting(id, (draft) => {
        draft.status = 'discarded'
        draft.updatedAt = now()
        files.removeAll(draft.id)
        draft.attachments = []
      }),
    undo: (id: string): TaskDraftResult<TaskDraft> =>
      onWaiting(id, (draft) => {
        if (!draft.previous) {
          return {
            ok: false,
            reason: 'error',
            message: 'There is no earlier version to go back to.'
          }
        }
        const { bodyText, ...fields } = draft.previous
        setFields(draft, fields, 'user')
        draft.bodyText = bodyText
        draft.previous = null
        return undefined
      }),
    addAttachments: (id: string, paths: string[]): TaskDraftResult<TaskDraft> =>
      onWaiting(id, (draft) => {
        draft.attachments = files.copyIn(draft.id, paths, 'user', draft.attachments)
        draft.updatedAt = now()
      }),
    removeAttachment: (id: string, attachmentId: string): TaskDraftResult<TaskDraft> =>
      onWaiting(id, (draft) => {
        files.drop(
          draft.id,
          draft.attachments.filter((f) => f.id === attachmentId)
        )
        draft.attachments = draft.attachments.filter((f) => f.id !== attachmentId)
        draft.updatedAt = now()
      }),
    async attachmentBytes(id: string, attachmentId: string): Promise<TaskDraftResult<Uint8Array>> {
      if (!drafts.find((d) => d.id === id)?.attachments.some((f) => f.id === attachmentId)) {
        return GONE
      }
      try {
        return { ok: true, value: await files.read(id, attachmentId) }
      } catch (error) {
        return { ok: false, reason: 'error', message: (error as Error).message }
      }
    }
  }
}
