import { useEffect, useState } from 'react'
import { hasGitFeatures } from '../../../../shared/repo-kind'
import { normalizeGitSubpath } from '../../../../shared/source-control-root'
import type { NestedRepoScanResult, Repo } from '../../../../shared/types'
import { useAppStore } from '@/store'

// Deep enough for app/public/wp-content/themes/<theme> from a site root.
export const NESTED_SOURCE_CONTROL_SCAN_OPTIONS = { maxDepth: 6, maxRepos: 10, timeoutMs: 5000 }

export type NestedRepoScanState = { status: 'idle' | 'scanning' | 'done'; candidates: string[] }

const IDLE: NestedRepoScanState = { status: 'idle', candidates: [] }

// Why: once per project per session; the sidebar remounts on every tab switch.
const scansByKey = new Map<string, Promise<string[]>>()
const resultsByKey = new Map<string, string[]>()

/** Repos found under the project, relative to it. The project root itself is not a candidate. */
export function relativeNestedRepoCandidates(scan: NestedRepoScanResult): string[] {
  const root = scan.selectedPath.replace(/[\\/]+$/, '')
  const found: string[] = []
  for (const candidate of scan.repos) {
    const rest = candidate.path.startsWith(root) ? candidate.path.slice(root.length) : ''
    // Must continue past a separator: /sites/hub-old is not inside /sites/hub.
    if (!/^[\\/]/.test(rest)) {
      continue
    }
    const relative = normalizeGitSubpath(rest.replace(/^[\\/]+/, ''))
    if (relative) {
      found.push(relative)
    }
  }
  return found
}

/** A folder project without its own git root, outside a folder workspace. */
export function canUseNestedSourceControlRepo(repo: Repo | null | undefined): repo is Repo {
  return Boolean(repo) && !hasGitFeatures(repo as Repo)
}

function scanKey(repo: Repo, rootPath: string): string {
  return `${repo.id}\0${repo.connectionId ?? ''}\0${rootPath}`
}

async function runScan(repo: Repo, rootPath: string): Promise<string[]> {
  const scan = await window.api.projectGroups.scanNested({
    path: rootPath,
    ...(repo.connectionId ? { connectionId: repo.connectionId } : {}),
    options: NESTED_SOURCE_CONTROL_SCAN_OPTIONS
  })
  return relativeNestedRepoCandidates(scan)
}

/** Validates one folder the user picked: true when it is the root of a git repo. */
export async function isNestedRepoRoot(repo: Repo, folderPath: string): Promise<boolean> {
  try {
    const scan = await window.api.projectGroups.scanNested({
      path: folderPath,
      ...(repo.connectionId ? { connectionId: repo.connectionId } : {}),
      options: { maxDepth: 0, maxRepos: 1, timeoutMs: 5000 }
    })
    return scan.selectedPathKind === 'git_repo'
  } catch {
    return false
  }
}

/**
 * Repos inside a folder project, scanned once per session. With exactly one found and nothing
 * chosen yet, it becomes the project's Source Control repo straight away.
 */
export function useNestedSourceControlRepos(
  repo: Repo | null | undefined,
  rootPath: string | null,
  enabled: boolean
): NestedRepoScanState {
  const updateRepo = useAppStore((s) => s.updateRepo)
  const active = enabled && canUseNestedSourceControlRepo(repo) && rootPath !== null
  // '' means the user turned it off; don't scan again on their behalf.
  const optedOut = repo?.gitSubpath === ''
  const key = active && !optedOut ? scanKey(repo, rootPath) : null
  const [state, setState] = useState<NestedRepoScanState>(() =>
    key && resultsByKey.has(key) ? { status: 'done', candidates: resultsByKey.get(key)! } : IDLE
  )

  useEffect(() => {
    if (!key || !repo || !rootPath) {
      setState(IDLE)
      return
    }
    const cached = resultsByKey.get(key)
    if (cached) {
      setState({ status: 'done', candidates: cached })
      return
    }
    let live = true
    setState({ status: 'scanning', candidates: [] })
    let pending = scansByKey.get(key)
    if (!pending) {
      pending = runScan(repo, rootPath).catch(() => [])
      scansByKey.set(key, pending)
    }
    void pending.then((candidates) => {
      resultsByKey.set(key, candidates)
      if (candidates.length === 1 && repo.gitSubpath === undefined) {
        void updateRepo(repo.id, { gitSubpath: candidates[0] })
      }
      if (live) {
        setState({ status: 'done', candidates })
      }
    })
    return () => {
      live = false
    }
    // repo identity is captured through key; re-running on every repo object change rescans nothing
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  return state
}

export function _resetNestedSourceControlScans(): void {
  scansByKey.clear()
  resultsByKey.clear()
}
