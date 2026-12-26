// Which tools the user's settings let agents reach, resolved once per list or call.

import type { ProjectPagesAgentAccess } from '../../../shared/agent-capabilities'
import type { SiteMcpContext, SiteMcpTool } from './site-mcp-context'

export type SiteMcpToolGateSource = Pick<
  SiteMcpContext,
  'siteSetupEnabled' | 'projectPagesAccess' | 'allToolsListed' | 'shownToolGroups'
>

export type SiteMcpToolGates = {
  siteSetup: boolean
  pages: ProjectPagesAgentAccess
}

export function readSiteMcpToolGates(context: SiteMcpToolGateSource): SiteMcpToolGates {
  return {
    siteSetup: context.siteSetupEnabled(),
    pages: context.projectPagesAccess?.() ?? 'off'
  }
}

export function isSiteMcpToolAllowed(tool: SiteMcpTool, gates: SiteMcpToolGates): boolean {
  if (tool.requiresSiteSetup && !gates.siteSetup) {
    return false
  }
  return !tool.pagesAccess || gates.pages === 'write' || gates.pages === tool.pagesAccess
}
