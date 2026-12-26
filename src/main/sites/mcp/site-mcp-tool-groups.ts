// The tools an agent is not shown until it asks, and the tool it asks with.
//
// Why: every listed tool costs context in every session, and most sessions touch a handful. These
// groups are hidden, not refused: `show_tools` lists them under their own names, so a client's
// per-tool permissions still apply, and a call by name works either way.

import type { SiteMcpTool } from './site-mcp-context'
import { SITE_MCP_CUSTOM_STEP_TOOLS } from './site-mcp-custom-step-tools'
import { SITE_MCP_ENV_TOOLS } from './site-mcp-env-tools'
import { SITE_MCP_LIGHTHOUSE_TOOLS } from './site-mcp-lighthouse-tools'
import { SITE_MCP_LOCAL_SETUP_TOOLS } from './site-mcp-local-setup-tools'
import { SITE_MCP_PAGES_TOOLS } from './site-mcp-pages-tools'
import { SITE_MCP_PROJECT_WRITE_TOOLS } from './site-mcp-project-write-tools'
import { SITE_MCP_REQUEST_TOOLS } from './site-mcp-request-tools'
import { SITE_MCP_SETUP_READ_TOOLS } from './site-mcp-setup-read-tools'
import { SITE_MCP_SITE_WRITE_TOOLS } from './site-mcp-site-write-tools'
import { SITE_MCP_STEP_LIBRARY_TOOLS } from './site-mcp-step-library-tools'
import { isSiteMcpToolAllowed, readSiteMcpToolGates } from './site-mcp-tool-gates'
import { SITE_MCP_WP_FIELD_TOOLS } from './site-mcp-wp-field-tools'
import { SITE_MCP_WP_SNAPSHOT_TOOLS } from './site-mcp-wp-snapshot-tools'

export const SHOW_TOOLS_NAME = 'show_tools'

/** Read-only lookups every deploy decision needs, so they stay listed. */
const ALWAYS_LISTED_ENV_TOOLS = new Set(['get_resolved_environment', 'which_env_for_branch'])

const EXTRA_PAGES_TOOLS = new Set([
  'query_database',
  'set_page_properties',
  'make_database',
  'page_blocks',
  'list_page_tags',
  'attach_page_file',
  'diagram_shapes',
  'read_diagram',
  'edit_diagram',
  'render_diagram'
])

export const SITE_MCP_TOOL_GROUPS = {
  wp_fields: [...SITE_MCP_WP_FIELD_TOOLS, ...SITE_MCP_WP_SNAPSHOT_TOOLS],
  custom_steps: [...SITE_MCP_CUSTOM_STEP_TOOLS, ...SITE_MCP_STEP_LIBRARY_TOOLS],
  environments: SITE_MCP_ENV_TOOLS.filter((tool) => !ALWAYS_LISTED_ENV_TOOLS.has(tool.name)),
  project_setup: [
    ...SITE_MCP_SETUP_READ_TOOLS,
    ...SITE_MCP_PROJECT_WRITE_TOOLS,
    ...SITE_MCP_SITE_WRITE_TOOLS,
    ...SITE_MCP_LOCAL_SETUP_TOOLS
  ],
  requests: SITE_MCP_REQUEST_TOOLS,
  lighthouse: SITE_MCP_LIGHTHOUSE_TOOLS,
  pages_extra: SITE_MCP_PAGES_TOOLS.filter((tool) => EXTRA_PAGES_TOOLS.has(tool.name))
} satisfies Record<string, readonly SiteMcpTool[]>

export type SiteMcpToolGroupName = keyof typeof SITE_MCP_TOOL_GROUPS

const GROUP_NAMES = Object.keys(SITE_MCP_TOOL_GROUPS) as SiteMcpToolGroupName[]

const GROUP_BY_TOOL = new Map<string, SiteMcpToolGroupName>(
  GROUP_NAMES.flatMap((group) =>
    SITE_MCP_TOOL_GROUPS[group].map((tool): [string, SiteMcpToolGroupName] => [tool.name, group])
  )
)

/** Null for a tool that is always listed. */
export function siteMcpToolGroupOf(toolName: string): SiteMcpToolGroupName | null {
  return GROUP_BY_TOOL.get(toolName) ?? null
}

export const SITE_MCP_SHOW_TOOLS: readonly SiteMcpTool[] = [
  {
    name: SHOW_TOOLS_NAME,
    description:
      'Lists more muster-sites tools when the ones you see do not cover the job. Groups: wp_fields (read, write and revert ACF and post fields, run PHP files), custom_steps (custom import/deploy steps), environments (list and edit site environments), project_setup (projects, worktrees, local sites), requests (HTTP requests and their environments), lighthouse (page audits), pages_extra (page databases, diagrams, files).',
    inputSchema: {
      type: 'object',
      properties: {
        groups: { type: 'array', items: { type: 'string', enum: GROUP_NAMES } }
      },
      required: ['groups'],
      additionalProperties: false
    },
    run: async (context, args) => {
      const asked = Array.isArray(args.groups) ? args.groups : [args.groups]
      const known = GROUP_NAMES.filter((name) => asked.includes(name))
      const unknown = asked.filter((name) => !GROUP_NAMES.includes(name as SiteMcpToolGroupName))
      const gates = readSiteMcpToolGates(context)
      const groups: Record<string, string[]> = {}
      for (const name of known) {
        groups[name] = SITE_MCP_TOOL_GROUPS[name]
          .filter((tool) => isSiteMcpToolAllowed(tool, gates))
          .map((tool) => tool.name)
        context.shownToolGroups?.add(name)
      }
      if (known.length > 0) {
        context.announceToolsChanged?.()
      }
      return {
        ok: known.length > 0,
        groups,
        ...(unknown.length > 0 ? { unknown_groups: unknown, valid_groups: GROUP_NAMES } : {}),
        note: 'These tools are now in this server\'s tool list. If your client does not show them, ask the user to turn on "Show agents every site tool" in Muster\'s Agent Capabilities settings and restart the session. An empty group is turned off in those settings.'
      }
    }
  }
]
