// Toasts for timed releases: one tick toast per burst of posts, and a toast per draft sent back.
import { useEffect } from 'react'
import { translate } from '@/i18n/i18n'
import {
  entryKind,
  type CommentDraftReleaseOutcome
} from '../../../../shared/comment-draft-release'
import { showTaskReleaseOutcome } from '../task-drafts/task-draft-toasts'
import { describeBotsCommentDraftFailure } from '../bots/bots-comment-draft-failure-message'
import { showReassignFailed } from '../bots/bots-comment-draft-post-action'
import { currentCommentDraftQueue } from './comment-draft-queue-feed'
import { draftTaskMeta, showDraftToast } from './comment-draft-toasts'
import { openCommentDraftsTab } from './use-agent-draft-arrival-toast'
import { requestCommentDraftFocus } from './comment-draft-focus-request'

// Posts landing this close together share one toast.
const BURST_MS = 2_500

type Posted = Extract<CommentDraftReleaseOutcome, { status: 'posted' }>

function taskOf(outcome: CommentDraftReleaseOutcome) {
  return currentCommentDraftQueue().tasks[outcome.entry.taskId] ?? null
}

function titleOf(outcome: CommentDraftReleaseOutcome): string {
  return taskOf(outcome)?.title ?? outcome.entry.preview
}

function showPosted(batch: Posted[]): void {
  if (batch.length === 1) {
    const [only] = batch
    const { entry } = only
    showDraftToast({
      tone: 'success',
      eyebrow: entry.reassignName
        ? translate(
            'auto.components.bots.commentDrafts.reassigned',
            'Posted and reassigned to {{value0}}',
            { value0: entry.reassignName }
          )
        : translate('auto.components.commentDrafts.released.posted', 'Comment posted'),
      title: titleOf(only),
      meta: draftTaskMeta(taskOf(only), entry.taskId)
    })
    return
  }
  showDraftToast({
    tone: 'success',
    eyebrow: translate('auto.components.commentDrafts.released.postedMany', 'Queued comments sent'),
    title: translate(
      'auto.components.commentDrafts.released.postedCount',
      '{{value0}} comments posted',
      {
        value0: batch.length
      }
    ),
    meta: batch.map((o) => titleOf(o)).join(' · ')
  })
}

function showSentBack(outcome: Exclude<CommentDraftReleaseOutcome, Posted>): void {
  const meta = draftTaskMeta(taskOf(outcome), outcome.entry.taskId)
  const openDrafts = {
    primaryLabel: translate('auto.components.commentDrafts.released.openDrafts', 'Open drafts'),
    onPrimary: () => {
      requestCommentDraftFocus(outcome.entry.draftId)
      openCommentDraftsTab()
    }
  }
  if (outcome.status === 'changed') {
    showDraftToast({
      tone: 'attention',
      eyebrow: translate(
        'auto.components.commentDrafts.released.changed',
        'Changed since you queued it, back in drafts'
      ),
      title: titleOf(outcome),
      meta,
      ...openDrafts
    })
    return
  }
  if (outcome.status === 'gone') {
    showDraftToast({
      tone: 'attention',
      eyebrow: translate(
        'auto.components.commentDrafts.released.gone',
        'Not sent: already posted or discarded'
      ),
      title: titleOf(outcome),
      meta
    })
    return
  }
  showDraftToast({
    tone: 'danger',
    eyebrow: describeBotsCommentDraftFailure(outcome.failure),
    title: titleOf(outcome),
    meta: `${meta} · ${translate('auto.components.commentDrafts.released.backInDrafts', 'Back in drafts')}`,
    ...openDrafts
  })
}

export function useCommentDraftReleaseToasts(): void {
  useEffect(() => {
    let batch: Posted[] = []
    let timer: ReturnType<typeof setTimeout> | null = null
    const flush = (): void => {
      timer = null
      if (batch.length > 0) {
        showPosted(batch)
      }
      batch = []
    }
    const stop = window.api.bots.onCommentDraftReleased((outcome) => {
      if (entryKind(outcome.entry) === 'task') {
        showTaskReleaseOutcome(outcome)
        return
      }
      if (outcome.status !== 'posted') {
        showSentBack(outcome)
        return
      }
      const { entry } = outcome
      if (outcome.reassignError && entry.reassignTo !== undefined) {
        showReassignFailed(
          entry,
          { userId: entry.reassignTo, name: entry.reassignName ?? '' },
          outcome.reassignError
        )
        return
      }
      batch.push(outcome)
      if (timer === null) {
        timer = setTimeout(flush, BURST_MS)
      }
    })
    return () => {
      stop()
      if (timer !== null) {
        clearTimeout(timer)
      }
      flush()
    }
  }, [])
}
