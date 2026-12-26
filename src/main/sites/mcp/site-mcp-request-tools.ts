// Requests tools: open, update and send saved requests, list what the project has, and set environments.
import { HTTP_METHODS } from '../../../shared/requests-types'
import { parseAgentRequestDraft } from '../../../shared/project-tool-agent-input'
import { writeHttpFile } from '../../../shared/project-tool-http-file'
import { readEnvFileValues, readHttpImportFile } from '../../../shared/project-tool-request-files'
import type { SiteMcpContext, SiteMcpTool } from './site-mcp-context'
import { callProjectToolOp } from './site-mcp-project-tool-bridge'
import { objectSchema } from './site-mcp-schemas'

type Args = Record<string, unknown>

const NAME_LIST = { type: 'array', items: { type: 'string' } }
const FOLDER = { type: 'string', description: 'Folder path, e.g. "Red61/Events"; "" = top level.' }
const CAPTURES = {
  type: 'array',
  description: 'After a send, set env variables: [{variable, from: json|xml|header|regex, path}].',
  items: { type: 'object' }
}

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
        folder: FOLDER,
        captures: CAPTURES,
        save_only: { type: 'boolean', description: 'Save without opening a tab.' },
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
      'Saved requests with their folders, environments (secrets masked) and recent sends. request_id returns one request in full.',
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
      'Create or update a Requests environment by name. variables merge in; secret_names are masked and encrypted. from_env_file reads values from a .env file in cwd without showing them (secret unless in plain_names). A saved secret stays masked unless you send a new value.',
    inputSchema: objectSchema(
      {
        name: { type: 'string' },
        variables: { type: 'object' },
        from_env_file: { type: 'string', description: 'Path in cwd, e.g. .env' },
        map: { type: 'object', description: '{variable: ENV_KEY}; omit to take every key.' },
        secret_names: NAME_LIST,
        plain_names: NAME_LIST,
        remove: NAME_LIST
      },
      ['name']
    ),
    run: async (context, args) => {
      const { from_env_file: envFile, map, ...rest } = args
      if (typeof envFile !== 'string' || !envFile.trim()) {
        return callProjectToolOp(context, 'set_request_environment', rest)
      }
      const { values, missing } = readEnvFileValues(context.cwd, envFile, map)
      const result = (await callProjectToolOp(context, 'set_request_environment', {
        ...rest,
        env_values: values
      })) as Args
      return missing.length > 0 ? { ...result, missing_env_keys: missing } : result
    }
  },
  {
    name: 'save_requests',
    description:
      'Save up to 50 requests without opening tabs. Each is {name, method, url, headers, query, body, folder, captures} or {request_id, ...changes}; a same-named request in the same folder is updated.',
    inputSchema: objectSchema(
      {
        requests: { type: 'array', items: { type: 'object' } },
        folder: { ...FOLDER, description: 'Default folder for requests that do not name one.' }
      },
      ['requests']
    ),
    run: (context, args) => callProjectToolOp(context, 'save_requests', args)
  },
  {
    name: 'request_folders',
    description:
      'Manage folders of saved requests. list; create {path}; rename {path, name}; move {path, to} (to "" = top level); delete {path} moves its requests up one level.',
    inputSchema: objectSchema(
      {
        action: { type: 'string', enum: ['list', 'create', 'rename', 'move', 'delete'] },
        path: FOLDER,
        name: { type: 'string' },
        to: FOLDER
      },
      ['action']
    ),
    run: (context, args) => callProjectToolOp(context, 'request_folders', args)
  },
  {
    name: 'import_http_file',
    description:
      'Import a .http/.rest file from cwd as saved requests, into a folder named after the file unless folder is given. @variables fill gaps in environment (default: the folder name).',
    inputSchema: objectSchema(
      { path: { type: 'string' }, folder: FOLDER, environment: { type: 'string' } },
      ['path']
    ),
    run: (context, args) => {
      const file = readHttpImportFile(context.cwd, String(args.path ?? ''))
      return callProjectToolOp(context, 'import_http_file', {
        http_text: file.text,
        folder: typeof args.folder === 'string' ? args.folder : file.folder,
        ...(typeof args.environment === 'string' ? { environment: args.environment } : {})
      })
    }
  }
]
