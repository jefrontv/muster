// IPC and wiring for the timed release queue: queue, cancel, send now, and the release itself.
import { rename, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { BrowserWindow, ipcMain, powerMonitor } from 'electron'
import type {
  BotsCommentDraftResult,
  BotsCommentDraft
} from '../../shared/bots-comment-draft-types'
import {
  entryKind,
  pickReleaseJitterMs,
  readCommentDraftRelease,
  type CommentDraftQueueState,
  type CommentDraftReleaseOutcome,
  type CommentDraftReleaseSettings,
  type DraftKind,
  type QueuedCommentDraft
} from '../../shared/comment-draft-release'
import { getCanonicalUserDataPath } from '../persistence'
import { botsCommentDrafts, onBotsCommentDraftsChanged } from '../bots/bots-sidecar'
import { AGENT_DRAFT_ID_PREFIX } from '../comment-drafts/agent-comment-draft-store'
import type { DraftReleaseAccess } from '../comment-drafts/draft-release-access'
import { commentDrafts } from '../comment-drafts/comment-drafts'
import { goneBotDraftIds } from '../comment-drafts/queued-bot-draft-prune'
import {
  createCommentDraftReleaseQueue,
  type CommentDraftReleaseQueue,
  type CommentDraftReleaseRetry,
  type PersistedCommentDraftQueue
} from '../comment-drafts/comment-draft-release-queue'
import { releaseTaskEntry } from '../task-drafts/task-draft-release'
import { acClient } from './activecollab-operation-context'

const CHANNELS = [
  'commentDrafts:queue',
  'commentDrafts:queueState',
  'commentDrafts:cancelQueued',
  'commentDrafts:cancelAllQueued',
  'commentDrafts:releaseQueuedNow',
  'commentDrafts:delayQueued',
  'commentDrafts:releaseAllQueued'
] as const

const FILE = 'comment-draft-release-queue.json'
const PREVIEW_CHARS = 160

export type ReleaseDeps = {
  getSettings: () => { commentDraftRelease?: Partial<CommentDraftReleaseSettings> }
  /** Posts now, the same path as the Post button. */
  postNow: (args: {
    id: string
    reassignTo?: number
  }) => Promise<
    | BotsCommentDraftResult<BotsCommentDraft>
    | { ok: false; reason: 'reassign-failed'; message: string; draft: BotsCommentDraft }
  >
  guarded: <T>(call: () => Promise<BotsCommentDraftResult<T>>) => Promise<BotsCommentDraftResult<T>>
  parse: {
    draftId: (value: unknown) => string
    positiveInt: (value: unknown, name: string) => number
    text: (value: unknown, name: string, max: number) => string
    editBody: (value: unknown) => { bodyHtml: string; bodyText: string; baseVersion: number }
  }
}

let queue: CommentDraftReleaseQueue | null = null

/** The running queue, for the task draft handlers that share it. */
export function draftReleaseQueue(): CommentDraftReleaseQueue | null {
  return queue
}
let stopResume: (() => void) | null = null
let stopBotPrune: (() => void) | null = null

/** The queue as the MCP draft tools see it; read per call, so a re-registered queue is picked up. */
export const draftReleaseAccess: DraftReleaseAccess = {
  state: () => queue?.state() ?? null,
  cancel: (id) => queue?.cancel(id) ?? false
}

/** Drafts the queue holds, which the drafts list leaves out. */
export function queuedCommentDraftIds(): Set<string> {
  return queue?.ids() ?? new Set()
}

function broadcast(channel: string, payload?: unknown): void {
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed()) {
      window.webContents.send(channel, payload)
    }
  }
}

function queuePath(): string {
  return join(getCanonicalUserDataPath(), FILE)
}

async function load(): Promise<PersistedCommentDraftQueue | null> {
  try {
    const parsed = JSON.parse(await readFile(queuePath(), 'utf8')) as PersistedCommentDraftQueue
    return Array.isArray(parsed.entries) ? parsed : null
  } catch {
    return null
  }
}

async function save(state: PersistedCommentDraftQueue): Promise<void> {
  const path = queuePath()
  const temp = `${path}.${process.pid}.tmp`
  await writeFile(temp, JSON.stringify(state), 'utf8')
  await rename(temp, path)
}

const draftKindArg = (value: unknown): DraftKind | undefined =>
  value === 'comment' || value === 'task' ? value : undefined

export function previewLine(text: string): string {
  const line = text.replace(/\s+/g, ' ').trim()
  return line.length > PREVIEW_CHARS ? `${line.slice(0, PREVIEW_CHARS - 1)}…` : line
}

async function releaseEntry(
  deps: ReleaseDeps,
  entry: QueuedCommentDraft
): Promise<CommentDraftReleaseOutcome | CommentDraftReleaseRetry> {
  try {
    acClient()
  } catch {
    return { status: 'retry', reason: 'ActiveCollab is not connected.' }
  }
  if (entryKind(entry) === 'task') {
    return releaseTaskEntry(entry)
  }
  if (!entry.draftId.startsWith(AGENT_DRAFT_ID_PREFIX)) {
    const bots = await botsCommentDrafts.list('waiting')
    if (!bots.ok && bots.reason === 'unavailable') {
      return {
        status: 'retry',
        reason: 'Muster Bots is not running. Open the Bots tab to send bot drafts.'
      }
    }
  }
  const listed = await commentDrafts.list('waiting')
  if (!listed.ok) {
    return { status: 'retry', reason: 'message' in listed ? listed.message : listed.reason }
  }
  const draft = listed.value.find((d) => d.id === entry.draftId)
  if (!draft) {
    return { entry, status: 'gone' }
  }
  if (draft.version !== entry.version) {
    return { entry, status: 'changed' }
  }
  const result = await deps.postNow({ id: entry.draftId, reassignTo: entry.reassignTo })
  if (result.ok) {
    return { entry, status: 'posted' }
  }
  if (result.reason === 'reassign-failed') {
    return { entry, status: 'posted', reassignError: result.message }
  }
  if (result.reason === 'unavailable') {
    return { status: 'retry', reason: result.message }
  }
  return { entry, status: 'failed', failure: result }
}

export function registerCommentDraftReleaseHandlers(deps: ReleaseDeps): void {
  for (const channel of CHANNELS) {
    ipcMain.removeHandler(channel)
  }
  queue?.stop()
  queue = createCommentDraftReleaseQueue({
    now: Date.now,
    load,
    save,
    release: (entry) => releaseEntry(deps, entry),
    onChange: (state: CommentDraftQueueState) => {
      broadcast('commentDrafts:queueChanged', state)
      // The drafts lists hide queued ids, so they change with the queue.
      broadcast('bots:commentDraftsChanged')
      broadcast('taskDrafts:changed')
    },
    onReleased: (outcome) => broadcast('commentDrafts:released', outcome),
    setTimer: (fn, ms) => setTimeout(fn, ms),
    clearTimer: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>)
  })
  const current = queue
  void current.start()
  stopResume?.()
  const onResume = (): void => current.wake()
  powerMonitor.on('resume', onResume)
  stopResume = () => powerMonitor.removeListener('resume', onResume)
  stopBotPrune?.()
  stopBotPrune = onBotsCommentDraftsChanged(() => {
    void (async () => {
      if (goneBotDraftIds(current.state().entries, new Set()).length === 0) {
        return
      }
      const listed = await botsCommentDrafts.list('waiting')
      // Bots away: keep the entries; the release retries and reports properly.
      if (!listed.ok) {
        return
      }
      const waiting = new Set(listed.value.map((d) => d.id))
      for (const id of goneBotDraftIds(current.state().entries, waiting)) {
        current.cancel(id)
      }
    })().catch(() => {})
  })

  const { draftId, positiveInt, text, editBody } = deps.parse

  ipcMain.handle('commentDrafts:queue', (_event, args: unknown) =>
    deps.guarded<BotsCommentDraft>(async () => {
      const input = (args ?? {}) as Record<string, unknown>
      const id = draftId(input.id)
      const settings = readCommentDraftRelease(deps.getSettings())
      if (settings.mode === 'instant') {
        return { ok: false, reason: 'error', message: 'Timed release is off.' }
      }
      let draft: BotsCommentDraft
      if (input.edit !== undefined) {
        // Saved first, so the version queued is the text the user is looking at.
        const saved = await commentDrafts.update({ id, ...editBody(input.edit) })
        if (!saved.ok) {
          return saved
        }
        draft = saved.value
      } else {
        const listed = await commentDrafts.list('waiting')
        if (!listed.ok) {
          return listed
        }
        const found = listed.value.find((d) => d.id === id)
        if (!found) {
          return {
            ok: false,
            reason: 'gone',
            message: 'This draft was already posted or discarded.'
          }
        }
        draft = found
      }
      current.enqueue({
        draftId: id,
        version: draft.version,
        projectId: draft.projectId,
        taskId: draft.taskId,
        preview: previewLine(draft.bodyText),
        ...(input.reassignTo === undefined
          ? {}
          : {
              reassignTo: positiveInt(input.reassignTo, 'reassignTo'),
              reassignName:
                input.reassignName === undefined
                  ? undefined
                  : text(input.reassignName, 'reassignName', 200)
            }),
        spacing: settings.mode,
        minutes: settings.minutes,
        jitterMs: pickReleaseJitterMs(settings.variance),
        actionedAt: Date.now()
      })
      return { ok: true, value: draft }
    })
  )
  ipcMain.handle('commentDrafts:queueState', () => current.state())
  ipcMain.handle('commentDrafts:cancelQueued', (_event, id: unknown) =>
    deps.guarded(async () => ({ ok: true, value: current.cancel(draftId(id)) }))
  )
  ipcMain.handle('commentDrafts:cancelAllQueued', (_event, kind: unknown) => {
    current.cancelAll(draftKindArg(kind))
  })
  ipcMain.handle('commentDrafts:releaseQueuedNow', (_event, id: unknown) =>
    deps.guarded(async () => {
      current.releaseNow(draftId(id))
      return { ok: true, value: null }
    })
  )
  ipcMain.handle('commentDrafts:delayQueued', (_event, id: unknown) =>
    deps.guarded(async () => ({ ok: true, value: current.delay(draftId(id), 60_000) }))
  )
  ipcMain.handle('commentDrafts:releaseAllQueued', (_event, kind: unknown) => {
    current.releaseAll(draftKindArg(kind))
  })
}
