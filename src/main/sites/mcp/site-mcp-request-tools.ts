// Requests tools: open, update and send saved requests, list what the project has, and set environments.
import { HTTP_METHODS } from '../../../shared/requests-types'
import { parseAgentRequestDraft } from '../../project-tool-data/project-tool-agent-input'
import { writeHttpFile } from '../../project-tool-data/project-tool-http-file'
import type { SiteMcpContext, SiteMcpTool } from './site-mcp-context'
import { callProjectToolOp } from './site-mcp-project-tool-bridge'
import { objectSchema } from './site-mcp-schemas'

type Args = Record<string, unknown>

const NAME_LIST = { type: 'array', items: { type: 'string' } }

// An update only names what changes, so the .http file is written from the saved result.
async function savedDraft(context: SiteMcpContext, args: Args, requestId: unknown) {
  if (typeof requestId !== 'string' || !requestId) {
    return parseAgentRequestDraft(args)
  }
  const saved = (await callProjectToolOp(context, 'list_requests', {
    request_id: requestId
  })) as Args
  return parseAgentRequestDraft(saved)
}

export const SITE_MCP_REQUEST_TOOLS: readonly SiteMcpTool[] = [
  {
    name: 'open_request',
    description:
      "Open an HTTP request in a Muster Requests tab, saved to the project. request_id updates or renames a saved one (only passed fields change). environment fills {{variables}}. send=true also returns status, time, size and the body's first 2 KB.",
    inputSchema: objectSchema(
      {
        request_id: { type: 'string' },
        method: { type: 'string', enum: [...HTTP_METHODS] },
        url: { type: 'string', description: 'Required unless request_id. {{var}} allowed.' },
        headers: { type: 'object' },
        query: { type: 'object' },
        body: { type: 'object', description: '{json} | {form} | {raw, content_type}' },
        name: { type: 'string' },
        environment: { type: 'string', description: 'Name or id.' },
        send: { type: 'boolean' },
        save_http_file: { type: 'string', description: 'Also write a .http file (path in cwd).' }
      },
      []
    ),
    run: async (context, args) => {
      const { save_http_file: httpFile, ...requestArgs } = args
      // A new request is validated first, so a bad one never leaves a .http file behind.
      if (!requestArgs.request_id) {
        parseAgentRequestDraft(requestArgs)
      }
      const result = await callProjectToolOp(context, 'open_request', requestArgs)
      if (typeof httpFile !== 'string' || !httpFile.trim()) {
        return result
      }
      const draft = await savedDraft(context, requestArgs, requestArgs.request_id)
      return { ...result, http_file: writeHttpFile(context.cwd, httpFile, draft) }
    }
  },
  {
    name: 'list_requests',
    description:
      'Saved requests, environments (secrets masked) and recent sends. request_id returns one request in full.',
    inputSchema: objectSchema(
      {
        request_id: { type: 'string' },
        limit: { type: 'number', description: 'Recent sends (default 10).' }
      },
      []
    ),
    run: (context, args) => callProjectToolOp(context, 'list_requests', args)
  },
  {
    name: 'set_request_environment',
    description:
      'Create or update a Requests environment by name. variables merge in; secret_names are masked and encrypted.',
    inputSchema: objectSchema(
      {
        name: { type: 'string' },
        variables: { type: 'object' },
        secret_names: NAME_LIST,
        plain_names: NAME_LIST,
        remove: NAME_LIST
      },
      ['name']
    ),
    run: (context, args) => callProjectToolOp(context, 'set_request_environment', args)
  }
]
