// Binds agent Requests and Lighthouse ops to the app: its data store, services, workspaces and window.
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { getTrustedUIRendererWebContents } from '../ipc/ui'
import {
  PROJECT_TOOL_OPEN_TAB_CHANNEL,
  type ProjectToolOpenTabRequest
} from '../../shared/project-tool-open-tab-types'
import type { ProjectToolWorkspaces } from './project-tool-agent-caller'
import type { ProjectToolAgentDeps } from './project-tool-agent-ops'
import { projectToolData } from './project-tool-data'
import { projectToolService } from './project-tool-services'

type WorkspaceSource = Pick<
  OrcaRuntimeService,
  'listRepos' | 'listFolderWorkspaces' | 'listManagedWorktrees'
>

async function readWorkspaces(runtime: WorkspaceSource | null): Promise<ProjectToolWorkspaces> {
  if (!runtime) {
    return { repos: [], worktrees: [], folderWorkspaces: [] }
  }
  // Worktree scans can fail on an unreachable SSH host; repos and folders still resolve the project.
  const listed = await runtime.listManagedWorktrees(undefined, 10_000).catch(() => null)
  return {
    repos: runtime.listRepos(),
    worktrees: listed?.worktrees ?? [],
    folderWorkspaces: runtime.listFolderWorkspaces()
  }
}

function openTabInWindow(request: ProjectToolOpenTabRequest): boolean {
  const renderer = getTrustedUIRendererWebContents()
  if (!renderer) {
    return false
  }
  renderer.send(PROJECT_TOOL_OPEN_TAB_CHANNEL, request)
  return true
}

export function createProjectToolAgentDeps(
  runtime: () => WorkspaceSource | null
): ProjectToolAgentDeps {
  return {
    data: projectToolData(),
    service: projectToolService,
    workspaces: () => readWorkspaces(runtime()),
    openTab: openTabInWindow
  }
}
