// What every agent op receives: the app's deps, who called, and the project the call lands in.
import type { ProjectToolOpenTabRequest } from '../../shared/project-tool-open-tab-types'
import type {
  ProjectToolAgentSource,
  ProjectToolCaller,
  ProjectToolWorkspaces
} from './project-tool-agent-caller'
import type { ProjectToolDataStore } from './project-tool-data-store'
import type { ProjectToolServices } from './project-tool-services'

export type ProjectToolAgentDeps = {
  data: Pick<ProjectToolDataStore, 'get' | 'list' | 'save' | 'remove'>
  service: <K extends keyof ProjectToolServices>(name: K) => ProjectToolServices[K]
  workspaces: () => Promise<ProjectToolWorkspaces>
  /** False when no Muster window can show the tab. */
  openTab: (request: ProjectToolOpenTabRequest) => boolean
  now?: () => number
  newId?: () => string
}

export type AgentArgs = Record<string, unknown>

export type AgentContext = {
  deps: ProjectToolAgentDeps
  caller: ProjectToolCaller
  projectId: string
  source: ProjectToolAgentSource
  now: number
}

export function tabStatus(
  ctx: AgentContext,
  request: Omit<ProjectToolOpenTabRequest, 'worktreeId'>
): string {
  if (!ctx.caller.worktreeId) {
    return 'not opened: no Muster workspace contains your working directory'
  }
  return ctx.deps.openTab({ ...request, worktreeId: ctx.caller.worktreeId })
    ? 'opened'
    : 'not opened: no Muster window is open'
}
