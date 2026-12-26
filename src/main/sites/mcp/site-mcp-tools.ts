// The Muster site tool surface, transport-agnostic.
//
// One flat table assembled from the per-domain groups, plus the dispatcher. Nothing here knows
// about stdio, JSON-RPC or Electron: the table is a pure function of SiteMcpContext, so the same
// definitions can be served over any transport and exercised in a unit test against a fake Store.
//
// Tool names are ocsites' names, unchanged, so agent prompts written against ocsites-mcp keep
// working after the Python daemon is decommissioned.

import { SiteEnvironmentLockedError } from '../pipeline-contract'
import { environmentLockToolFields } from '../site-environment-lock-message'
import { SiteMcpToolError } from './site-mcp-arguments'
import { formatSiteMcpToolResult, type SiteMcpToolResult } from './site-mcp-response-guard'
import { SITE_MCP_APPROVAL_TOOLS } from './site-mcp-approval-tools'
import { SITE_MCP_CONFIG_TOOLS } from './site-mcp-config-tools'
import type { SiteMcpContext, SiteMcpJsonSchema, SiteMcpTool } from './site-mcp-context'
import {
  isSiteMcpToolAllowed,
  readSiteMcpToolGates,
  type SiteMcpToolGateSource
} from './site-mcp-tool-gates'
import { SHOW_TOOLS_NAME, SITE_MCP_SHOW_TOOLS, siteMcpToolGroupOf } from './site-mcp-tool-groups'
import { SITE_MCP_CUSTOM_STEP_TOOLS } from './site-mcp-custom-step-tools'
import { SITE_MCP_STEP_LIBRARY_TOOLS } from './site-mcp-step-library-tools'
import { SITE_MCP_DISCOVERY_TOOLS } from './site-mcp-discovery-tools'
import { SITE_MCP_ENV_TOOLS } from './site-mcp-env-tools'
import { SITE_MCP_JOB_TOOLS } from './site-mcp-job-tools'
import { SITE_MCP_PIPELINE_TOOLS } from './site-mcp-pipeline-tools'
import { SITE_MCP_RUN_TOOLS } from './site-mcp-run-tools'
import { SITE_MCP_LOCAL_SETUP_TOOLS } from './site-mcp-local-setup-tools'
import { SITE_MCP_SITE_SETUP_TOOLS } from './site-mcp-site-setup-tools'
import { SITE_MCP_PROJECT_WRITE_TOOLS } from './site-mcp-project-write-tools'
import { SITE_MCP_SETUP_READ_TOOLS } from './site-mcp-setup-read-tools'
import { SITE_MCP_SITE_WRITE_TOOLS } from './site-mcp-site-write-tools'
import { SITE_MCP_SSH_TOOLS } from './site-mcp-ssh-tools'
import { SITE_MCP_TRANSFER_TOOLS } from './site-mcp-transfer-tools'
import { SITE_MCP_PLAN_TOOLS } from './site-mcp-plan-tools'
import { SITE_MCP_COMMENT_DRAFT_TOOLS } from './site-mcp-comment-draft-tools'
import { SITE_MCP_TASK_DRAFT_TOOLS } from './site-mcp-task-draft-tools'
import { SITE_MCP_PAGES_TOOLS } from './site-mcp-pages-tools'
import { SITE_MCP_REQUEST_TOOLS } from './site-mcp-request-tools'
import { SITE_MCP_LIGHTHOUSE_TOOLS } from './site-mcp-lighthouse-tools'
import { SITE_MCP_WP_CLI_TOOLS } from './site-mcp-wp-cli-tools'
import { SITE_MCP_WP_FIELD_TOOLS } from './site-mcp-wp-field-tools'
import { SITE_MCP_WP_SNAPSHOT_TOOLS } from './site-mcp-wp-snapshot-tools'

export const SITE_MCP_SERVER_NAME = 'muster-sites'

export const SITE_MCP_TOOLS: readonly SiteMcpTool[] = [
  ...SITE_MCP_DISCOVERY_TOOLS,
  ...SITE_MCP_CONFIG_TOOLS,
  ...SITE_MCP_CUSTOM_STEP_TOOLS,
  ...SITE_MCP_STEP_LIBRARY_TOOLS,
  ...SITE_MCP_ENV_TOOLS,
  ...SITE_MCP_RUN_TOOLS,
  ...SITE_MCP_SSH_TOOLS,
  ...SITE_MCP_WP_CLI_TOOLS,
  ...SITE_MCP_WP_FIELD_TOOLS,
  ...SITE_MCP_WP_SNAPSHOT_TOOLS,
  ...SITE_MCP_TRANSFER_TOOLS,
  ...SITE_MCP_JOB_TOOLS,
  ...SITE_MCP_PIPELINE_TOOLS,
  ...SITE_MCP_PLAN_TOOLS,
  ...SITE_MCP_COMMENT_DRAFT_TOOLS,
  ...SITE_MCP_TASK_DRAFT_TOOLS,
  ...SITE_MCP_PAGES_TOOLS,
  ...SITE_MCP_REQUEST_TOOLS,
  ...SITE_MCP_LIGHTHOUSE_TOOLS,
  ...SITE_MCP_SETUP_READ_TOOLS,
  ...SITE_MCP_PROJECT_WRITE_TOOLS,
  ...SITE_MCP_SITE_WRITE_TOOLS,
  ...SITE_MCP_SITE_SETUP_TOOLS,
  ...SITE_MCP_LOCAL_SETUP_TOOLS,
  ...SITE_MCP_APPROVAL_TOOLS,
  ...SITE_MCP_SHOW_TOOLS
]

export type SiteMcpToolDescriptor = {
  name: string
  description: string
  inputSchema: SiteMcpJsonSchema
}

/**
 * What this agent sees. A tool its settings switch off is hidden rather than refused, so a model
 * does not try other spellings; a tool in an unopened group is hidden to save context.
 */
function listedTools(context: SiteMcpToolGateSource): SiteMcpTool[] {
  const gates = readSiteMcpToolGates(context)
  const listAll = context.allToolsListed?.()
  return SITE_MCP_TOOLS.filter((tool) => {
    if (!isSiteMcpToolAllowed(tool, gates)) {
      return false
    }
    if (listAll !== false) {
      return listAll === undefined || tool.name !== SHOW_TOOLS_NAME
    }
    const group = siteMcpToolGroupOf(tool.name)
    return group === null || context.shownToolGroups?.has(group) === true
  })
}

/** The `tools/list` payload: descriptors only, never the handlers. No context lists every tool. */
export function listSiteMcpToolDescriptors(
  context?: SiteMcpToolGateSource
): SiteMcpToolDescriptor[] {
  return (context ? listedTools(context) : SITE_MCP_TOOLS).map((tool) => ({
    name: tool.name,
    description: tool.description,
    inputSchema: tool.inputSchema
  }))
}

export function findSiteMcpTool(name: string): SiteMcpTool | null {
  return SITE_MCP_TOOLS.find((tool) => tool.name === name) ?? null
}

export type { SiteMcpToolResult }

/** Keys a closed schema does not declare; clients are not required to enforce the schema. */
function unknownArgumentKeys(tool: SiteMcpTool, args: Record<string, unknown>): string[] {
  const schema = tool.inputSchema
  if (schema.additionalProperties !== false) {
    return []
  }
  const known = new Set(Object.keys(schema.properties ?? {}))
  return Object.keys(args)
    .filter((key) => !known.has(key))
    .sort()
}

/**
 * Runs one tool. A tool failure is reported as an `isError` result, not a thrown exception and not
 * a JSON-RPC error: the model needs to read the message and correct itself, and an exception
 * escaping here would take the whole stdio server down with it.
 */
export async function dispatchSiteMcpTool(
  context: SiteMcpContext,
  tool: SiteMcpTool,
  args: Record<string, unknown>
): Promise<SiteMcpToolResult> {
  const gated = tool.requiresSiteSetup || tool.pagesAccess
  if (gated && !isSiteMcpToolAllowed(tool, readSiteMcpToolGates(context))) {
    return formatSiteMcpToolResult(
      tool.name,
      {
        ok: false,
        error: tool.pagesAccess
          ? `${tool.name} is off. The user can let agents use Pages in Muster's Agent Capabilities settings. Nothing was run.`
          : `${tool.name} is off. The user can turn on "Let agents create and set up projects" in Muster's Agent Capabilities settings. Nothing was run.`
      },
      true
    )
  }
  const unknown = unknownArgumentKeys(tool, args)
  if (unknown.length > 0) {
    // A misspelled `environment` on a deploy used to be dropped and the branch's env deployed.
    return formatSiteMcpToolResult(
      tool.name,
      {
        ok: false,
        error: `Unknown argument(s) for ${tool.name}: ${unknown.join(', ')}. Nothing was run.`,
        valid_keys: Object.keys(tool.inputSchema.properties ?? {}).sort()
      },
      true
    )
  }
  try {
    return formatSiteMcpToolResult(tool.name, await tool.run(context, args), false)
  } catch (error) {
    // Raised by the SSH chokepoint: the lock was already in force, or this very call locked it.
    if (error instanceof SiteEnvironmentLockedError) {
      return formatSiteMcpToolResult(tool.name, environmentLockToolFields(error.lock), true)
    }
    if (error instanceof SiteMcpToolError) {
      return formatSiteMcpToolResult(
        tool.name,
        { ok: false, error: error.message, ...error.details },
        true
      )
    }
    return formatSiteMcpToolResult(
      tool.name,
      {
        ok: false,
        error: error instanceof Error ? error.message : String(error)
      },
      true
    )
  }
}
