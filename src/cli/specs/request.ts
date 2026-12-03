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
  'folder',
  'captures',
  'save-only',
  'worktree'
]

const REQUEST_USAGE =
  "<method> <url> [--headers '<json>'] [--query '<json>'] [--body-json <json>|--body-form '<json>'|--body-raw <text> [--content-type <type>]] [--name <label>] [--request-id <id>] [--environment <name>] [--folder <path>] [--captures '<json>'] [--save-only] [--save-http <path.http>] [--worktree <selector>] [--json]"

const REQUEST_NOTES = [
  'Same as the open_request MCP tool: saves the request to the project in Muster and opens it in a Requests tab.',
  '--headers, --query and --body-form take a JSON object of name to value. --save-http writes a .http file inside the current directory.',
  '--request-id updates a saved request: only the flags you pass change. --environment fills {{variables}} from that environment.',
  '--folder puts the request in a folder ("Red61/Events"; "" for the top level). --save-only saves it without opening a tab.',
  '--captures takes a JSON list of {variable, from: json|xml|header|regex, path}; after a send they set those variables in --environment.'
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
      "muster request env <name> [--set '<json>'] [--from-env-file <path> [--map var=KEY,...]] [--secret <names>] [--not-secret <names>] [--remove <names>] [--worktree <selector>] [--json]",
    allowedFlags: [
      ...GLOBAL_FLAGS,
      'name',
      'set',
      'from-env-file',
      'map',
      'secret',
      'not-secret',
      'remove',
      'worktree'
    ],
    positionalArgs: ['name'],
    notes: [
      '--set merges a JSON object of name to value. --secret, --not-secret and --remove take comma-separated variable names.',
      'Secret values are masked in Muster and encrypted on disk.',
      '--from-env-file reads values from a .env file in the current directory without printing them; --map picks and renames keys. They are secret unless named in --not-secret.'
    ],
    examples: [
      'muster request env Local --set \'{"baseUrl":"https://site.test","token":"abc"}\' --secret token',
      'muster request env Live --from-env-file .env --map webKey=RED61_LIVE_API_KEY'
    ]
  },
  {
    path: ['request', 'save'],
    summary: 'Save up to 50 requests without opening tabs',
    usage:
      "muster request save --requests '<json>' [--folder <path>] [--worktree <selector>] [--json]",
    allowedFlags: [...GLOBAL_FLAGS, 'requests', 'folder', 'worktree'],
    notes: [
      '--requests is a JSON list of {name, method, url, headers, query, body, folder, captures}, or {request_id, ...changes}.',
      'A request with the same name in the same folder is updated. --folder is the default for requests that do not name one.'
    ],
    examples: [
      'muster request save --folder Red61 --requests \'[{"name":"Events","method":"GET","url":"{{base}}/events"}]\''
    ]
  },
  {
    path: ['request', 'folders'],
    summary: 'List, create, rename, move or delete folders of saved requests',
    usage:
      'muster request folders [list|create|rename|move|delete] [--path <folder>] [--name <new name>] [--to <parent>] [--worktree <selector>] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'action', 'path', 'name', 'to', 'worktree'],
    positionalArgs: ['action'],
    notes: [
      'rename takes --name; move takes --to ("" for the top level). delete moves the folder\'s requests up one level.'
    ],
    examples: [
      'muster request folders create --path Red61/Events',
      'muster request folders move --path Red61/Events --to ""'
    ]
  },
  {
    path: ['request', 'import'],
    summary: 'Import a .http or .rest file as saved requests',
    usage:
      'muster request import <file.http> [--folder <path>] [--environment <name>] [--worktree <selector>] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'file', 'folder', 'environment', 'worktree'],
    positionalArgs: ['file'],
    notes: [
      "Requests go in a folder named after the file unless --folder is given. The file's @variables fill gaps in --environment (default: the folder name)."
    ],
    examples: ['muster request import requests/red61.http']
  }
]
