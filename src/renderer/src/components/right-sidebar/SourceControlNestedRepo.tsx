import { ChevronDown, FolderGit2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { translate } from '@/i18n/i18n'
import { useAppStore } from '@/store'
import { useRepoById } from '@/store/selectors'
import { getActiveGitSubpath } from '../../../../shared/source-control-root'
import type { Repo } from '../../../../shared/types'
import {
  canUseNestedSourceControlRepo,
  useNestedSourceControlRepos,
  type NestedRepoScanState
} from './source-control-nested-repo-scan'

function RepoBar({
  repo,
  subpath,
  scan
}: {
  repo: Repo
  subpath: string
  scan: NestedRepoScanState
}): React.JSX.Element {
  const updateRepo = useAppStore((s) => s.updateRepo)
  const others = scan.candidates.filter((candidate) => candidate !== subpath)
  return (
    <div className="flex items-center gap-2 border-b border-border px-3 py-1.5 text-xs">
      <FolderGit2 className="size-3.5 shrink-0 text-muted-foreground" />
      <span className="min-w-0 flex-1 truncate font-mono text-muted-foreground" title={subpath}>
        {subpath}
      </span>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="xs">
            {translate('auto.components.right.sidebar.SourceControlNestedRepo.change', 'Change')}
            <ChevronDown />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {others.map((candidate) => (
            <DropdownMenuItem
              key={candidate}
              className="font-mono text-xs"
              onSelect={() => void updateRepo(repo.id, { gitSubpath: candidate })}
            >
              {candidate}
            </DropdownMenuItem>
          ))}
          {others.length > 0 ? <DropdownMenuSeparator /> : null}
          <DropdownMenuItem onSelect={() => void updateRepo(repo.id, { gitSubpath: '' })}>
            {translate(
              'auto.components.right.sidebar.SourceControlNestedRepo.stop',
              'Stop using a repo'
            )}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

function RepoPicker({ repo, scan }: { repo: Repo; scan: NestedRepoScanState }): React.JSX.Element {
  const updateRepo = useAppStore((s) => s.updateRepo)
  if (scan.status !== 'done') {
    return (
      <p className="px-3 py-4 text-xs text-muted-foreground">
        {translate(
          'auto.components.right.sidebar.SourceControlNestedRepo.scanning',
          'Looking for a git repo in this project…'
        )}
      </p>
    )
  }
  if (scan.candidates.length === 0) {
    return (
      <p className="px-3 py-4 text-xs text-muted-foreground">
        {translate(
          'auto.components.right.sidebar.SourceControlNestedRepo.none',
          'No git repo found in this project. Right-click a folder in Files and choose Use for Source Control.'
        )}
      </p>
    )
  }
  return (
    <div className="flex flex-col gap-1 px-3 py-3">
      <p className="pb-1 text-xs text-muted-foreground">
        {translate(
          'auto.components.right.sidebar.SourceControlNestedRepo.pick',
          'Pick the repo Source Control should use:'
        )}
      </p>
      {scan.candidates.map((candidate) => (
        <Button
          key={candidate}
          variant="outline"
          size="sm"
          className="justify-start font-mono text-xs"
          onClick={() => void updateRepo(repo.id, { gitSubpath: candidate })}
        >
          <FolderGit2 />
          <span className="truncate">{candidate}</span>
        </Button>
      ))}
    </div>
  )
}

/** Source Control for a folder project runs in the repo chosen inside it, or asks for one. */
export function SourceControlNestedRepoGate({
  children
}: {
  children: React.ReactNode
}): React.JSX.Element {
  const activeWorktreeId = useAppStore((s) => s.activeWorktreeId)
  const activeWorktree = useAppStore((s) =>
    activeWorktreeId ? (s.getKnownWorktreeById(activeWorktreeId) ?? null) : null
  )
  const repo = useRepoById(activeWorktree?.repoId ?? null)
  const nested = canUseNestedSourceControlRepo(repo)
  const scan = useNestedSourceControlRepos(repo, activeWorktree?.path ?? null, nested)
  if (!nested || !repo) {
    return <>{children}</>
  }
  const subpath = getActiveGitSubpath(repo)
  if (subpath === null) {
    return <RepoPicker repo={repo} scan={scan} />
  }
  return (
    <div className="flex h-full min-h-0 flex-col">
      <RepoBar repo={repo} subpath={subpath} scan={scan} />
      <div className="min-h-0 flex-1">{children}</div>
    </div>
  )
}
