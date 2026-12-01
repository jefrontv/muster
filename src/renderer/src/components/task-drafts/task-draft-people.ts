// Assignee names for task draft cards, from one roster read shared by every card.
import { useEffect, useState } from 'react'
import { useAppStore } from '@/store'

let roster: Promise<Map<number, string>> | null = null

function loadRoster(): Promise<Map<number, string>> {
  roster ??= useAppStore
    .getState()
    .listActiveCollabUsers()
    .then((result) => {
      if (!result.ok) {
        roster = null
        return new Map<number, string>()
      }
      return new Map(result.value.map((user) => [user.id, user.name]))
    })
  return roster
}

export function useActiveCollabUserName(userId: number | null): string | null {
  const [names, setNames] = useState<Map<number, string> | null>(null)
  useEffect(() => {
    if (userId === null) {
      return
    }
    let live = true
    void loadRoster().then((loaded) => {
      if (live) {
        setNames(loaded)
      }
    })
    return () => {
      live = false
    }
  }, [userId])
  return userId === null ? null : (names?.get(userId) ?? null)
}
