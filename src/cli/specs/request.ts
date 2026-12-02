import type { CommandSpec } from '../args'
import { GLOBAL_FLAGS } from '../args'

const REQUEST_FLAGS = [
  ...GLOBAL_FLAGS,
  'method',
  'url',
  'headers',
  'query',
  'body-json',
  'body-form',
  'body-raw',
  'content-type',
  'name',
  'request-id',
  'environment',
  'save-http',
  'worktree'
]

const REQUEST_USAGE =
  "<method> <url> [--headers '<json>'] [--query '<json>'] [--body-json <json>|--body-form '<json>'|--body-raw <text> [--content-type <type>]] [--name <label>] [--request-id <id>] [--environment <name>] [--save-http <path.http>] [--worktree <selector>] [--json]"

const REQUEST_NOTES = [
  'Same as the open_request MCP tool: saves the request to the project in Muster and opens it in a Requests tab.',
  '--headers, --query and --body-form take a JSON object of name to value. --save-http writes a .http file inside the current directory.',
  '--request-id updates a saved request: only the flags you pass change. --environment fills {{variables}} from that environment.'
]

export const REQUEST_COMMAND_SPECS: CommandSpec[] = [
  {
    path: ['request', 'open'],
    summary: 'Open a filled-in HTTP request in a Muster Requests tab',
    usage: `muster request open ${REQUEST_USAGE}`,
    allowedFlags: REQUEST_FLAGS,
    positionalArgs: ['method', 'url'],
    notes: REQUEST_NOTES,
    examples: [
      'muster request open GET https://api.example.com/users --query \'{"page":"2"}\'',
      'muster request open POST https://example.test/api --body-json \'{"name":"Ada"}\' --save-http requests/create.http'
    ]
  },
  {
    path: ['request', 'send'],
    summary: 'Open a request in a Requests tab, send it, and print the response',
    usage: `muster request send ${REQUEST_USAGE}`,
    allowedFlags: REQUEST_FLAGS,
    positionalArgs: ['method', 'url'],
    notes: [
      ...REQUEST_NOTES,
      'Prints status, time, size and the first 2 KB of the body. The tab re-sends on open only for GET, HEAD and OPTIONS.'
    ],
    examples: ['muster request send GET https://example.test/wp-json/ --json']
  },
  {
    path: ['request', 'list'],
    summary: "List the project's saved requests, environments and recent sends",
    usage: 'muster request list [--request-id <id>] [--limit <n>] [--worktree <selector>] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'request-id', 'limit', 'worktree'],
    notes: ['Secret environment values are masked. --request-id prints one request in full.'],
    examples: ['muster request list', 'muster request list --request-id 3f2a… --json']
  },
  {
    path: ['request', 'env'],
    summary: 'Create or update a Requests environment',
    usage:
      "muster request env <name> [--set '<json>'] [--secret <names>] [--not-secret <names>] [--remove <names>] [--worktree <selector>] [--json]",
    allowedFlags: [...GLOBAL_FLAGS, 'name', 'set', 'secret', 'not-secret', 'remove', 'worktree'],
    positionalArgs: ['name'],
    notes: [
      '--set merges a JSON object of name to value. --secret, --not-secret and --remove take comma-separated variable names.',
      'Secret values are masked in Muster and encrypted on disk.'
    ],
    examples: [
      'muster request env Local --set \'{"baseUrl":"https://site.test","token":"abc"}\' --secret token'
    ]
  }
]
