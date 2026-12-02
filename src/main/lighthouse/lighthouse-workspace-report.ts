// Copies a run's JSON and HTML reports into lighthouse-reports/ in a workspace, local or over SSH.
import { mkdir, writeFile } from 'node:fs/promises'
import { join, posix } from 'node:path'
import type { FolderWorkspace, Repo } from '../../shared/types'
import { splitWorktreeIdForFilesystem } from '../../shared/worktree-id'
import type { IFilesystemProvider } from '../providers/types'

export const LIGHTHOUSE_REPORTS_FOLDER = 'lighthouse-reports'
const FOLDER_WORKSPACE_PREFIX = 'folder:'

export type LighthouseWorkspaceTarget = { root: string; connectionId: string | null }

type WorkspaceLookup = {
  getRepo: (id: string) => Repo | undefined
  getFolderWorkspace: (id: string) => FolderWorkspace | undefined
}

export function lighthouseWorkspaceTarget(
  worktreeId: string,
  lookup: WorkspaceLookup
): LighthouseWorkspaceTarget | null {
  if (worktreeId.startsWith(FOLDER_WORKSPACE_PREFIX)) {
    const workspace = lookup.getFolderWorkspace(worktreeId.slice(FOLDER_WORKSPACE_PREFIX.length))
    return workspace
      ? { root: workspace.folderPath, connectionId: workspace.connectionId ?? null }
      : null
  }
  const parsed = splitWorktreeIdForFilesystem(worktreeId)
  const repo = parsed ? lookup.getRepo(parsed.repoId) : undefined
  return parsed && repo
    ? { root: parsed.worktreePath, connectionId: repo.connectionId ?? null }
    : null
}

type ReportFile = { name: string; content: string }

/** Writes the files and returns their paths; SSH paths are POSIX because the remote host is. */
export async function writeLighthouseReportsToWorkspace(
  target: LighthouseWorkspaceTarget,
  files: ReportFile[],
  sshProvider: (connectionId: string) => IFilesystemProvider
): Promise<string[]> {
  if (target.connectionId) {
    const provider = sshProvider(target.connectionId)
    const dir = posix.join(target.root, LIGHTHOUSE_REPORTS_FOLDER)
    await provider.createDir(dir)
    const paths: string[] = []
    for (const file of files) {
      const path = posix.join(dir, file.name)
      await provider.writeFile(path, file.content)
      paths.push(path)
    }
    return paths
  }
  const dir = join(target.root, LIGHTHOUSE_REPORTS_FOLDER)
  await mkdir(dir, { recursive: true })
  const paths: string[] = []
  for (const file of files) {
    const path = join(dir, file.name)
    await writeFile(path, file.content, 'utf-8')
    paths.push(path)
  }
  return paths
}
