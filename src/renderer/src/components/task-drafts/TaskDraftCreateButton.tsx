// Create, or "Queue create" under timed release; "Confirm before creating" adds a tick/cross step.
import { LoaderCircle } from 'lucide-react'
import type React from 'react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { translate } from '@/i18n/i18n'
import type { TaskDraft } from '../../../../shared/task-draft-types'
import { CONFIRM_MS, DraftConfirmPrompt, releaseHint } from '../comment-drafts/DraftConfirmPrompt'
import { useCommentDraftReleasePrefs } from '../comment-drafts/use-comment-draft-release-settings'
import { createTaskDraft, type TaskDraftEditArgs } from './task-draft-create-action'

export function TaskDraftCreateButton({
  draft,
  size = 'xs',
  disabled = false,
  edit
}: {
  draft: TaskDraft
  size?: 'xs' | 'sm'
  disabled?: boolean
  /** Unsaved edits to save first, read at click time. */
  edit?: () => TaskDraftEditArgs | undefined
}): React.JSX.Element {
  const { release, confirm } = useCommentDraftReleasePrefs('task')
  const timed = release.mode !== 'instant'
  const [armed, setArmed] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!armed) {
      return
    }
    const timer = setTimeout(() => setArmed(false), CONFIRM_MS)
    return () => clearTimeout(timer)
  }, [armed])

  const run = async (): Promise<void> => {
    setArmed(false)
    setBusy(true)
    try {
      await createTaskDraft(draft, edit?.())
    } finally {
      setBusy(false)
    }
  }

  if (armed) {
    return (
      <DraftConfirmPrompt
        size={size}
        question={
          timed
            ? translate('auto.components.taskDrafts.confirmQueue', 'Queue this task?')
            : translate('auto.components.taskDrafts.confirmCreate', 'Create this task?')
        }
        confirmLabel={
          timed
            ? translate('auto.components.taskDrafts.confirmQueueLabel', 'Confirm queue')
            : translate('auto.components.taskDrafts.confirmCreateLabel', 'Confirm create')
        }
        onConfirm={() => void run()}
        onCancel={() => setArmed(false)}
      />
    )
  }

  return (
    <Button
      type="button"
      size={size}
      disabled={disabled || busy}
      title={timed ? releaseHint(release, 'task') : undefined}
      onClick={() => (confirm ? setArmed(true) : void run())}
      className="duration-150 animate-in fade-in-0 motion-reduce:animate-none"
    >
      {busy ? <LoaderCircle className="animate-spin" /> : null}
      {timed
        ? translate('auto.components.taskDrafts.queueCreate', 'Queue create')
        : translate('auto.components.taskDrafts.create', 'Create task')}
    </Button>
  )
}
