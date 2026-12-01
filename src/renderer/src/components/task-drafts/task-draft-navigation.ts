// Where task draft toasts send the user: the Tasks tab's Drafts view, or the task once it exists.
import { useAppStore } from '@/store'
import { requestCommentDraftFocus } from '../comment-drafts/comment-draft-focus-request'

/** The Tasks tab switches to Drafts when a focus request names a task draft. */
export function openTaskDraftsTab(draftId?: string): void {
  if (draftId) {
    requestCommentDraftFocus(draftId)
  }
  const store = useAppStore.getState()
  store.setActiveView('terminal')
  store.setRightSidebarTab('tasks')
  store.setRightSidebarOpen(true)
}

export function openCreatedTask(projectId: number, taskId: number): void {
  const store = useAppStore.getState()
  store.setActiveView('tasks')
  store.requestActiveCollabTask({ projectId, taskId })
}
