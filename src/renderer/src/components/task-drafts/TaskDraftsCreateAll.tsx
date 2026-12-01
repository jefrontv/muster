// The footer under the task drafts list: Create all, always behind a tick/cross confirm.
import type React from 'react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { translate } from '@/i18n/i18n'
import type { TaskDraft } from '../../../../shared/task-draft-types'
import { CONFIRM_MS, DraftConfirmPrompt } from '../comment-drafts/DraftConfirmPrompt'
import { createAllTaskDrafts, creatingLabel, useTaskDraftBulkRun } from './task-draft-bulk-create'

export function TaskDraftsCreateAll({ drafts }: { drafts: TaskDraft[] }): React.JSX.Element | null {
  const run = useTaskDraftBulkRun()
  const [confirming, setConfirming] = useState(false)
  useEffect(() => {
    if (!confirming) {
      return
    }
    const timer = setTimeout(() => setConfirming(false), CONFIRM_MS)
    return () => clearTimeout(timer)
  }, [confirming])
  if (drafts.length < 2 && !run) {
    return null
  }
  return (
    <div className="flex shrink-0 items-center justify-between gap-2 border-t border-chat-line-2 px-3 py-2">
      <span className="text-xs text-chat-ink-tertiary tabular-nums">
        {translate('auto.components.taskDrafts.bulk.shown', '{{value0}} task drafts', {
          value0: drafts.length
        })}
      </span>
      {confirming ? (
        <DraftConfirmPrompt
          size="sm"
          question={translate(
            'auto.components.taskDrafts.bulk.confirm',
            'Create {{value0}} tasks?',
            {
              value0: drafts.length
            }
          )}
          confirmLabel={translate('auto.components.taskDrafts.bulk.createAll', 'Create all')}
          onConfirm={() => {
            setConfirming(false)
            void createAllTaskDrafts(drafts)
          }}
          onCancel={() => setConfirming(false)}
        />
      ) : (
        <Button type="button" size="sm" disabled={run !== null} onClick={() => setConfirming(true)}>
          {run
            ? creatingLabel(Math.min(run.done + 1, run.total), run.total)
            : translate('auto.components.taskDrafts.bulk.createAll', 'Create all')}
        </Button>
      )}
    </div>
  )
}
