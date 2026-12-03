// Agent input for request folders, captures and .env files, shared by the MCP tools, the CLI and main.
import { ProjectToolAgentInputError } from './project-tool-agent-input'
import { normalizeRequestFolder } from './request-folders'
import {
  REQUEST_CAPTURE_SOURCES,
  type RequestCapture,
  type RequestCaptureSource
} from './requests-types'

type Args = Record<string, unknown>

const VARIABLE_NAME = /^[A-Za-z0-9_.-]{1,80}$/
const MAX_CAPTURES = 20

function fail(message: string): never {
  throw new ProjectToolAgentInputError(message)
}

/** Undefined when the agent left `folder` out (keep it where it is); "" means top level. */
export function parseAgentFolder(args: Args): string | undefined {
  const value = args.folder
  if (value === undefined || value === null) {
    return undefined
  }
  if (typeof value !== 'string') {
    return fail('\'folder\' must be a path like "Red61/Events", or "" for the top level.')
  }
  return normalizeRequestFolder(value)
}

/** Undefined when the agent left `captures` out; [] clears them. */
export function parseAgentCaptures(args: Args): RequestCapture[] | undefined {
  const value = args.captures
  if (value === undefined || value === null) {
    return undefined
  }
  if (!Array.isArray(value) || value.length > MAX_CAPTURES) {
    return fail(`'captures' must be a list of up to ${MAX_CAPTURES} {variable, from, path}.`)
  }
  return value.map((entry, index) => {
    const row = (entry ?? {}) as Args
    const variable = typeof row.variable === 'string' ? row.variable.trim() : ''
    const source = String(row.from ?? row.source ?? '') as RequestCaptureSource
    const path = typeof row.path === 'string' ? row.path.trim() : ''
    if (!VARIABLE_NAME.test(variable)) {
      fail(`captures[${index}].variable must be a variable name (letters, digits, _ . -).`)
    }
    if (!REQUEST_CAPTURE_SOURCES.includes(source)) {
      fail(`captures[${index}].from must be one of ${REQUEST_CAPTURE_SOURCES.join(', ')}.`)
    }
    if (!path || path.length > 500) {
      fail(`captures[${index}].path is required (at most 500 characters).`)
    }
    if (source === 'regex') {
      try {
        new RegExp(path)
      } catch {
        fail(`captures[${index}].path is not a valid regex.`)
      }
    }
    return { variable, source, path, enabled: row.enabled !== false }
  })
}

/** KEY=value lines; `export`, quotes and # comments are handled. */
export function parseEnvFile(text: string): Record<string, string> {
  const values: Record<string, string> = {}
  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    const match = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_.-]*)\s*=\s*(.*)$/.exec(raw)
    if (!match) {
      continue
    }
    let value = match[2].trim()
    const quote = value[0]
    if ((quote === '"' || quote === "'") && value.lastIndexOf(quote) > 0) {
      value = value.slice(1, value.lastIndexOf(quote))
      if (quote === '"') {
        value = value.replace(/\\n/g, '\n').replace(/\\"/g, '"')
      }
    } else {
      value = value.replace(/\s+#.*$/, '')
    }
    values[match[1]] = value
  }
  return values
}

/** `map` is {variable: ENV_KEY}; without it every key is taken under its own name. */
export function pickEnvValues(
  all: Readonly<Record<string, string>>,
  map: unknown
): { values: Record<string, string>; missing: string[] } {
  if (map === undefined || map === null) {
    return { values: { ...all }, missing: [] }
  }
  const pairs =
    typeof map === 'string'
      ? map
          .split(',')
          .map((pair) => pair.split('=').map((part) => part.trim()))
          .filter((pair) => pair.length === 2 && pair[0] && pair[1])
      : typeof map === 'object' && !Array.isArray(map)
        ? Object.entries(map as Args).map(([variable, key]) => [variable, String(key)])
        : fail("'map' must be {variable: ENV_KEY} (or variable=ENV_KEY,... in the CLI).")
  const values: Record<string, string> = {}
  const missing: string[] = []
  for (const [variable, key] of pairs) {
    if (!VARIABLE_NAME.test(variable)) {
      fail(`'${variable}' is not a valid variable name.`)
    }
    if (Object.hasOwn(all, key)) {
      values[variable] = all[key]
    } else {
      missing.push(key)
    }
  }
  return { values, missing }
}
