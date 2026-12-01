// One line for any task draft failure, for toasts and inline errors.
import type { TaskDraftResult } from '../../../../shared/task-draft-types'
import { describeActiveCollabFailure } from '../activecollab-failure-message'

type Failure = Exclude<TaskDraftResult<unknown>, { ok: true }>

export function taskDraftFailureMessage(failure: Failure): string {
  return failure.reason === 'create-failed'
    ? describeActiveCollabFailure(failure.failure)
    : failure.message
}
