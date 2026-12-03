// The Requests and Lighthouse ops agents can run, named once for the MCP bridge, the RPC method and the CLI.
export const PROJECT_TOOL_AGENT_OPS = [
  'open_request',
  'list_requests',
  'set_request_environment',
  'save_requests',
  'request_folders',
  'import_http_file',
  'start_lighthouse',
  'wait_lighthouse',
  'get_lighthouse_audit',
  'add_lighthouse_note',
  'set_lighthouse_summary',
  'list_lighthouse_runs'
] as const

export type ProjectToolAgentOp = (typeof PROJECT_TOOL_AGENT_OPS)[number]

export function isProjectToolAgentOp(value: unknown): value is ProjectToolAgentOp {
  return (PROJECT_TOOL_AGENT_OPS as readonly unknown[]).includes(value)
}
