// Create all: one task at a time, each awaited, since ActiveCollab refuses overlapping task creates.
import { Loader2 } from 'lucide-react'
import { createElement, useSyncExternalStore } from 'react'
import { toast } from 'sonner'
import { ActionToast } from '@/components/toasts/ActionToast'
import { translate } from '@/i18n/i18n'
import type { TaskDraft } from '../../../../shared/task-draft-types'
import { showDraftToast } from '../comment-drafts/comment-draft-toasts'
import { taskDraftFailureMessage } from './task-draft-failure'
import { openTaskDraftsTab } from './task-draft-navigation'

/** The run in progress: how many drafts are done out of how many. */
export type TaskDraftBulkRun = { done: number; total: number } | null

let current: TaskDraftBulkRun = null
const listeners = new Set<() => void>()

function setRun(next: TaskDraftBulkRun): void {
  current = next
  for (const listener of listeners) {
    listener()
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useTaskDraftBulkRun(): TaskDraftBulkRun {
  return useSyncExternalStore(subscribe, () => current)
}

export function creatingLabel(at: number, total: number): string {
  return translate(
    'auto.components.taskDrafts.bulk.creating',
    'Creating {{value0}} of {{value1}} tasks...',
    {
      value0: at,
      value1: total
    }
  )
}

function showProgress(toastId: string, at: number, total: number, name: string): void {
  toast.custom(
    (id) =>
      createElement(ActionToast, {
        toastId: id,
        icon: createElement(Loader2, {
          className: 'size-4 animate-spin motion-reduce:animate-none',
          'aria-hidden': true
        }),
        eyebrow: creatingLabel(at, total),
        title: name
      }),
    { id: toastId, duration: Infinity }
  )
}

function showDone(
  toastId: string,
  created: number,
  total: number,
  failed: { name: string; message: string }[]
): void {
  const first = failed[0]
  if (!first) {
    showDraftToast({
      id: toastId,
      tone: 'success',
      eyebrow: translate('auto.components.taskDrafts.bulk.allCreated', 'All tasks created'),
      title: translate('auto.components.taskDrafts.bulk.createdCount', 'Created {{value0}} tasks', {
        value0: created
      })
    })
    return
  }
  showDraftToast({
    id: toastId,
    tone: 'danger',
    eyebrow: translate(
      'auto.components.taskDrafts.bulk.createdSome',
      'Created {{value0}} of {{value1}} tasks',
      { value0: created, value1: total }
    ),
    title: first.name,
    meta:
      failed.length > 1
        ? `${first.message} ${translate('auto.components.commentDrafts.toastMore', '+{{value0}} more', { value0: failed.length - 1 })}`
        : first.message,
    primaryLabel: translate('auto.components.commentDrafts.released.openDrafts', 'Open drafts'),
    onPrimary: () => openTaskDraftsTab()
  })
}

/** Ignores release timing: the confirm before it is the guard. */
export async function createAllTaskDrafts(drafts: readonly TaskDraft[]): Promise<void> {
  if (current || drafts.length === 0) {
    return
  }
  const total = drafts.length
  const toastId = `task-draft-bulk-${Date.now()}`
  const failed: { name: string; message: string }[] = []
  let created = 0
  setRun({ done: 0, total })
  try {
    for (const [index, draft] of drafts.entries()) {
      showProgress(toastId, index + 1, total, draft.name)
      const result = await window.api.taskDrafts.create({ id: draft.id })
      if (result.ok) {
        created += 1
      } else {
        failed.push({ name: draft.name, message: taskDraftFailureMessage(result) })
        // Offline, signed out or not answering: the rest would fail the same way.
        if (result.reason === 'unavailable' || result.reason === 'maybe-created') {
          break
        }
      }
      setRun({ done: index + 1, total })
    }
  } finally {
    setRun(null)
  }
  showDone(toastId, created, total, failed)
}
