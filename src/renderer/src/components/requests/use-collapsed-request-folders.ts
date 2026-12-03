// Which request folders are collapsed, remembered per project.
import { useCallback, useEffect, useState } from 'react'

const KEY = 'muster.requests.collapsedFolders.'

function read(projectId: string | null): Set<string> {
  if (!projectId) {
    return new Set()
  }
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY + projectId) ?? '[]') as unknown
    return new Set(
      Array.isArray(raw) ? raw.filter((item): item is string => typeof item === 'string') : []
    )
  } catch {
    return new Set()
  }
}

export function useCollapsedRequestFolders(projectId: string | null): {
  collapsed: Set<string>
  toggle: (path: string) => void
} {
  const [collapsed, setCollapsed] = useState(() => read(projectId))
  useEffect(() => setCollapsed(read(projectId)), [projectId])
  const toggle = useCallback(
    (path: string) => {
      setCollapsed((current) => {
        const next = new Set(current)
        if (!next.delete(path)) {
          next.add(path)
        }
        if (projectId) {
          try {
            window.localStorage.setItem(KEY + projectId, JSON.stringify([...next]))
          } catch {
            // Storage can be unavailable; collapsing then lasts for this session only.
          }
        }
        return next
      })
    },
    [projectId]
  )
  return { collapsed, toggle }
}
