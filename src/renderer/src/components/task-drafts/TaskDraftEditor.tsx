// Edits a waiting task draft with the same fields as the create-task dialog; Save keeps it a draft.
import type React from 'react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { translate } from '@/i18n/i18n'
import type { ActiveCollabLabel } from '../../../../shared/activecollab-types'
import type { TaskDraft, TaskDraftFields } from '../../../../shared/task-draft-types'
import { activeCollabCommentBodyHtml } from '../activecollab-comment-body-html'
import {
  ActiveCollabRichBodyFrame,
  useActiveCollabRichBody
} from '../activecollab-rich-body-editor'
import { ActiveCollabTaskAssigneeField } from '../activecollab-task-assignee-field'
import { ActiveCollabTaskDueDateField } from '../activecollab-task-due-date-field'
import { ActiveCollabLabelChip, ActiveCollabLabelEditor } from '../activecollab-task-label-editor'
import { toggleActiveCollabLabelName } from '../activecollab-task-label-set'
import { taskDraftFailureMessage } from './task-draft-failure'
import { useTaskDraftLists } from './task-draft-lists'

const NO_LIST = 'none'
const FIELD_LABEL = 'text-[11px] font-semibold uppercase tracking-[0.05em] text-muted-foreground'

// Draft-only label objects: ids are placeholders and colours unknown until ActiveCollab has them.
const asLabels = (names: readonly string[]): ActiveCollabLabel[] =>
  names.map((name, index) => ({ id: -(index + 1), name, color: null }))

export function TaskDraftEditor({
  draft,
  onClose
}: {
  draft: TaskDraft
  onClose: () => void
}): React.JSX.Element {
  const lists = useTaskDraftLists(draft.projectId)
  const [name, setName] = useState(draft.name)
  const [taskListId, setTaskListId] = useState(draft.taskListId)
  const [assigneeId, setAssigneeId] = useState(draft.assigneeId)
  const [schedule, setSchedule] = useState({ startOn: draft.startOn, dueOn: draft.dueOn })
  const [labelNames, setLabelNames] = useState<string[]>(draft.labelNames)
  const [hidden, setHidden] = useState(draft.hiddenFromClients)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const body = useActiveCollabRichBody({
    projectId: draft.projectId,
    disabled: saving,
    initialHtml: draft.bodyHtml,
    placeholder: translate(
      'auto.components.activecollab.create_task.description_placeholder',
      'Add a description…'
    ),
    ariaLabel: translate('auto.components.activecollab.create_task.description', 'Description')
  })

  const save = async (): Promise<void> => {
    if (!name.trim()) {
      return
    }
    const fields: Partial<TaskDraftFields> = {
      name: name.trim(),
      taskListId,
      assigneeId,
      startOn: schedule.startOn,
      dueOn: schedule.dueOn,
      labelNames,
      hiddenFromClients: hidden,
      ...(body.editor ? { bodyHtml: activeCollabCommentBodyHtml(body.editor.state.doc) } : {})
    }
    setSaving(true)
    setError(null)
    const result = await window.api.taskDrafts.update({
      id: draft.id,
      baseVersion: draft.version,
      fields
    })
    setSaving(false)
    if (result.ok) {
      onClose()
      return
    }
    setError(taskDraftFailureMessage(result))
  }

  return (
    <div className="flex flex-col gap-3 py-1">
      <Input
        autoFocus
        value={name}
        disabled={saving}
        aria-label={translate('auto.components.activecollab.create_task.name', 'Name')}
        onChange={(event) => setName(event.target.value)}
        className="h-8 text-[13px]"
      />
      <ActiveCollabRichBodyFrame
        body={body}
        attachments={null}
        disabled={saving}
        dragging={false}
        footer={null}
      />
      <div className="grid grid-cols-[4.75rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2">
        <span className={FIELD_LABEL}>
          {translate('auto.components.activecollab.create_task.list', 'Task list')}
        </span>
        <Select
          value={taskListId === null ? NO_LIST : String(taskListId)}
          onValueChange={(value) => setTaskListId(value === NO_LIST ? null : Number(value))}
          disabled={saving || lists === null}
        >
          <SelectTrigger size="sm" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(lists ?? []).map((list) => (
              <SelectItem key={list.id} value={String(list.id)}>
                {list.name}
              </SelectItem>
            ))}
            <SelectItem value={NO_LIST}>
              {translate(
                'auto.components.activecollab.create_task.no_list',
                'No list (project default)'
              )}
            </SelectItem>
          </SelectContent>
        </Select>
        <span className={FIELD_LABEL}>
          {translate('auto.components.activecollab.task_workspace.assignee', 'Assignee')}
        </span>
        <ActiveCollabTaskAssigneeField
          task={{ assigneeId, assigneeName: null, projectId: draft.projectId }}
          disabled={saving}
          busy={false}
          onChange={setAssigneeId}
        />
        <span className={FIELD_LABEL}>
          {translate('auto.components.activecollab.task_workspace.due_date', 'Due date')}
        </span>
        <ActiveCollabTaskDueDateField
          startOn={schedule.startOn}
          dueOn={schedule.dueOn}
          disabled={saving}
          busy={false}
          onChange={setSchedule}
        />
        <span className={`${FIELD_LABEL} self-start pt-1`}>
          {translate('auto.components.activecollab.task_workspace.labels', 'Labels')}
        </span>
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          {asLabels(labelNames).map((label) => (
            <ActiveCollabLabelChip key={label.name} label={label} />
          ))}
          <ActiveCollabLabelEditor
            labels={asLabels(labelNames)}
            disabled={saving}
            busy={false}
            onToggle={(labelName) =>
              setLabelNames((previous) =>
                toggleActiveCollabLabelName(asLabels(previous), labelName)
              )
            }
          />
        </div>
        <span className={FIELD_LABEL}>
          {translate('auto.components.activecollab.task_workspace.clients', 'Clients')}
        </span>
        <label className="flex cursor-pointer items-center gap-2 text-[12px] text-foreground">
          <Checkbox
            checked={hidden}
            disabled={saving}
            onCheckedChange={(checked) => setHidden(checked === true)}
          />
          {translate(
            'auto.components.activecollab.task_workspace.hidden_from_clients',
            'Hidden from clients'
          )}
        </label>
      </div>
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
      <div className="flex justify-end gap-1">
        <Button type="button" variant="ghost" size="xs" disabled={saving} onClick={onClose}>
          {translate('auto.components.taskDrafts.cancelEdit', 'Cancel')}
        </Button>
        <Button
          type="button"
          size="xs"
          disabled={saving || !name.trim()}
          onClick={() => void save()}
        >
          {translate('auto.components.taskDrafts.saveEdit', 'Save draft')}
        </Button>
      </div>
    </div>
  )
}
