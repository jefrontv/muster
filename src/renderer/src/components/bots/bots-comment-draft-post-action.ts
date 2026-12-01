// Posting a draft, optionally handing the task back; a failed reassign after a good post is a toast with Retry.
// With timed release on, the draft is queued instead and the main process posts it later.
import { translate } from '@/i18n/i18n'
import type {
  BotsCommentDraft,
  BotsCommentDraftPostArgs,
  BotsCommentDraftResult,
  BotsHandBackPerson
} from '../../../../shared/bots-comment-draft-types'
import { draftTaskMeta, showDraftToast } from '../comment-drafts/comment-draft-toasts'
import { currentCommentDraftRelease } from '../comment-drafts/use-comment-draft-release-settings'

export type HandBackTo = Pick<BotsHandBackPerson, 'userId' | 'name'>

type DraftRef = Pick<BotsCommentDraft, 'projectId' | 'taskId' | 'bodyText'>

export function retryReassign(
  draft: Pick<BotsCommentDraft, 'projectId' | 'taskId'>,
  to: HandBackTo
): void {
  void window.api.bots
    .reassignCommentDraftTask({
      projectId: draft.projectId,
      taskId: draft.taskId,
      assigneeId: to.userId
    })
    .then((result) => {
      if (result.ok) {
        showReassigned(draft, to)
      } else {
        showReassignFailed(draft, to, result.reason === 'error' ? result.message : result.reason)
      }
    })
}

function draftTitle(draft: Pick<BotsCommentDraft, 'bodyText'> | { bodyText?: string }): string {
  return (draft.bodyText ?? '').replace(/\s+/g, ' ').trim()
}

export function showReassigned(
  draft: Pick<BotsCommentDraft, 'projectId' | 'taskId'> & { bodyText?: string },
  to: HandBackTo
): void {
  showDraftToast({
    tone: 'success',
    eyebrow: translate(
      'auto.components.bots.commentDrafts.reassigned',
      'Posted and reassigned to {{value0}}',
      {
        value0: to.name
      }
    ),
    title: draftTitle(draft) || to.name,
    meta: draftTaskMeta(null, draft.taskId)
  })
}

export function showReassignFailed(
  draft: Pick<BotsCommentDraft, 'projectId' | 'taskId'>,
  to: HandBackTo,
  message: string
): void {
  showDraftToast({
    tone: 'danger',
    eyebrow: translate(
      'auto.components.bots.commentDrafts.reassignFailed',
      "Posted, but couldn't reassign to {{value0}}",
      { value0: to.name }
    ),
    title: message,
    meta: draftTaskMeta(null, draft.taskId),
    primaryLabel: translate('auto.components.bots.commentDrafts.retryReassign', 'Retry'),
    onPrimary: () => retryReassign(draft, to)
  })
}

/** A reassign that fails after the comment posted counts as success here; the toast carries the retry. */
export async function postCommentDraft(
  draft: BotsCommentDraft | DraftRef,
  args: BotsCommentDraftPostArgs,
  handBackTo?: HandBackTo
): Promise<BotsCommentDraftResult<BotsCommentDraft>> {
  if (currentCommentDraftRelease().mode !== 'instant') {
    return window.api.bots.queueCommentDraft({
      id: args.id,
      edit: args.edit,
      ...(handBackTo ? { reassignTo: handBackTo.userId, reassignName: handBackTo.name } : {})
    })
  }
  const result = await window.api.bots.postCommentDraft(
    handBackTo ? { ...args, reassignTo: handBackTo.userId } : args
  )
  if (!handBackTo) {
    return result
  }
  if (result.ok) {
    showReassigned(draft, handBackTo)
    return result
  }
  if (result.reason === 'reassign-failed') {
    showReassignFailed(draft, handBackTo, result.message)
    return { ok: true, value: result.draft }
  }
  return result
}
