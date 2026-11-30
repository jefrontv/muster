// A task's subscribers with names, for the reassign menu. Both reads are cached by the store.
import { useAppStore } from '@/store'
import type { HandBackTo } from './bots-comment-draft-post-action'

export async function loadTaskSubscribers(
  projectId: number,
  taskId: number
): Promise<HandBackTo[]> {
  const store = useAppStore.getState()
  try {
    const [detail, members] = await Promise.all([
      store.fetchActiveCollabTaskDetail({ projectId, taskId }),
      store.listActiveCollabProjectMembers(projectId)
    ])
    if (!detail.ok) {
      return []
    }
    const names = new Map(members.ok ? members.value.map((user) => [user.id, user.name]) : [])
    return detail.value.subscriberIds.flatMap((userId) => {
      const name = names.get(userId)
      return name ? [{ userId, name }] : []
    })
  } catch {
    return []
  }
}
