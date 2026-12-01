// A project's task lists, read once per project per session for list names and the list picker.
import { useEffect, useState } from 'react'
import type { ActiveCollabTaskList } from '../../../../shared/activecollab-types'
import { activeCollabListProjectTasks } from '@/runtime/runtime-activecollab-client'

const cache = new Map<number, Promise<ActiveCollabTaskList[]>>()

function loadLists(projectId: number): Promise<ActiveCollabTaskList[]> {
  let pending = cache.get(projectId)
  if (!pending) {
    pending = activeCollabListProjectTasks({ projectId }).then((result) =>
      result.ok ? result.value.taskLists : []
    )
    // A failed read is retried next time rather than cached as "no lists".
    void pending.then((lists) => {
      if (lists.length === 0) {
        cache.delete(projectId)
      }
    })
    cache.set(projectId, pending)
  }
  return pending
}

export function useTaskDraftLists(projectId: number): ActiveCollabTaskList[] | null {
  const [lists, setLists] = useState<{ projectId: number; lists: ActiveCollabTaskList[] } | null>(
    null
  )
  useEffect(() => {
    let live = true
    void loadLists(projectId).then((loaded) => {
      if (live) {
        setLists({ projectId, lists: loaded })
      }
    })
    return () => {
      live = false
    }
  }, [projectId])
  return lists?.projectId === projectId ? lists.lists : null
}
