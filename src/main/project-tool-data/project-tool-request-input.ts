// Validates what an agent asks set_request_environment to change.
import {
  listOrCsv,
  optionalText,
  parseRows,
  ProjectToolAgentInputError
} from '../../shared/project-tool-agent-input'

type Args = Record<string, unknown>

export type AgentEnvironmentUpdate = {
  name: string
  variables: Record<string, string>
  secret: string[]
  notSecret: string[]
  remove: string[]
}

// The names a {{placeholder}} can use.
const VARIABLE_NAME = /^[A-Za-z0-9_.-]{1,80}$/

function names(args: Args, key: string): string[] {
  const list = listOrCsv(args[key], key)
  const bad = list.find((name) => !VARIABLE_NAME.test(name))
  if (bad !== undefined) {
    throw new ProjectToolAgentInputError(
      `'${key}' has '${bad}'; variable names use letters, digits, _ . and -.`
    )
  }
  return list
}

export function parseEnvironmentUpdate(args: Args): AgentEnvironmentUpdate {
  const name = optionalText(args, 'name', 80)
  if (!name) {
    throw new ProjectToolAgentInputError("'name' is required (the environment, e.g. Local).")
  }
  const rows = parseRows(args.variables, 'variables')
  const bad = rows.find((row) => !VARIABLE_NAME.test(row.name))
  if (bad) {
    throw new ProjectToolAgentInputError(
      `Variable '${bad.name}' is not a valid name; use letters, digits, _ . and -.`
    )
  }
  return {
    name,
    variables: Object.fromEntries(rows.map((row) => [row.name, row.value])),
    secret: names(args, 'secret_names'),
    notSecret: names(args, 'plain_names'),
    remove: names(args, 'remove')
  }
}
