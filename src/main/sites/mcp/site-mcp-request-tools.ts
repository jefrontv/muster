// open_request: a filled-in Requests tab an agent hands to the user, optionally sent and saved as .http.
import { HTTP_METHODS } from '../../../shared/requests-types'
import { parseAgentRequestDraft } from '../../project-tool-data/project-tool-agent-input'
import { writeHttpFile } from '../../project-tool-data/project-tool-http-file'
import type { SiteMcpTool } from './site-mcp-context'
import { callProjectToolOp } from './site-mcp-project-tool-bridge'
import { objectSchema } from './site-mcp-schemas'

export const SITE_MCP_REQUEST_TOOLS: readonly SiteMcpTool[] = [
  {
    name: 'open_request',
    description:
      "Open an HTTP request in a Muster Requests tab, saved to the project. send=true also sends it and returns status, time, size and the body's first 2 KB.",
    inputSchema: objectSchema(
      {
        method: { type: 'string', enum: [...HTTP_METHODS] },
        url: { type: 'string', description: '{{var}} placeholders allowed.' },
        headers: { type: 'object' },
        query: { type: 'object' },
        body: { type: 'object', description: '{json} | {form} | {raw, content_type}' },
        name: { type: 'string' },
        send: { type: 'boolean' },
        save_http_file: { type: 'string', description: 'Also write a .http file (path in cwd).' }
      },
      ['method', 'url']
    ),
    run: async (context, args) => {
      const { save_http_file: httpFile, ...requestArgs } = args
      // Validated here too, so a bad request never leaves a .http file behind.
      const draft = parseAgentRequestDraft(requestArgs)
      const result = await callProjectToolOp(context, 'open_request', requestArgs)
      if (typeof httpFile !== 'string' || !httpFile.trim()) {
        return result
      }
      return { ...result, http_file: writeHttpFile(context.cwd, httpFile, draft) }
    }
  }
]
