// Toasts for posting, reassigning and timed releases, all in the ActionToast style.
import { createElement } from 'react'
import { CircleAlert, CircleCheck, RotateCcw } from 'lucide-react'
import { toast } from 'sonner'
import { ActionToast, type ActionToastTone } from '@/components/toasts/ActionToast'
import { translate } from '@/i18n/i18n'
import type { BotsCommentDraftTask } from '../../../../shared/bots-comment-draft-types'

export type DraftToastTask = Pick<
  BotsCommentDraftTask,
  'title' | 'taskNumber' | 'projectName'
> | null

const DURATION = { success: 6_000, problem: 12_000 } as const

export function draftTaskMeta(task: DraftToastTask, taskId: number): string {
  return [
    task?.projectName ?? null,
    translate('auto.components.commentDrafts.toastTask', 'Task #{{value0}}', {
      value0: task?.taskNumber ?? taskId
    })
  ]
    .filter((part): part is string => Boolean(part))
    .join(' · ')
}

export function showDraftToast(args: {
  /** Replaces the toast with this id, e.g. a progress toast. */
  id?: string
  tone: ActionToastTone
  eyebrow: string
  title: string
  meta?: string
  primaryLabel?: string
  onPrimary?: () => void
}): void {
  const Icon =
    args.tone === 'success' ? CircleCheck : args.tone === 'danger' ? CircleAlert : RotateCcw
  toast.custom(
    (id) =>
      createElement(ActionToast, {
        toastId: id,
        tone: args.tone,
        icon: createElement(Icon, { className: 'size-4', 'aria-hidden': true }),
        eyebrow: args.eyebrow,
        title: args.title,
        meta: args.meta,
        primaryLabel: args.primaryLabel,
        onPrimary: args.onPrimary,
        secondaryLabel: args.primaryLabel
          ? translate('auto.components.commentDrafts.dismiss', 'Dismiss')
          : undefined
      }),
    { id: args.id, duration: args.tone === 'success' ? DURATION.success : DURATION.problem }
  )
}
