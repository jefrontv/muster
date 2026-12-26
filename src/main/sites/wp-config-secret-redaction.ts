// Masks passwords, keys and salts in `wp config get` / `wp config list` output, which agents read.

const SECRET_NAME =
  /pass|pwd|secret|salt|key|token|credential|auth|dsn|licen[cs]e|private|database_url/i
const MASK = '***'
// Formats whose rows carry the constant's name, so each value can be masked on its own.
const ROW_FORMATS: readonly string[] = ['table', 'csv', 'json', 'dotenv']
/** Starts a new row; anything else after a masked row is the rest of a multi-line value. */
const ROW_START = /^(?:["']?[A-Za-z_]\w*["']?(?:[\t,]|=['"])|[|+])/

export const WP_CONFIG_OUTPUT_HIDDEN =
  '[hidden: this output can hold passwords. Use `config list` without --fields, in table, csv, json or dotenv format.]'

export function redactWpConfigOutput(args: readonly string[], output: string): string {
  const [verb, sub, name] = args.filter((argument) => !argument.startsWith('-'))
  if (verb !== 'config' || (sub !== 'get' && sub !== 'list') || output.trim() === '') {
    return output
  }
  if (sub === 'get' && name !== undefined) {
    return SECRET_NAME.test(name) ? MASK : output
  }
  const formats = args.filter((argument) => argument.startsWith('--format'))
  const readable = formats.every((flag) => ROW_FORMATS.includes(flag.slice('--format='.length)))
  if (!readable || args.some((argument) => argument.startsWith('--field'))) {
    return WP_CONFIG_OUTPUT_HIDDEN
  }
  return redactJsonRows(output) ?? redactTextRows(output)
}

function redactJsonRows(output: string): string | null {
  let rows: unknown
  try {
    rows = JSON.parse(output)
  } catch {
    return null
  }
  if (!Array.isArray(rows)) {
    return null
  }
  return JSON.stringify(
    rows.map((row: unknown) => {
      const { name } = (row ?? {}) as { name?: unknown }
      return typeof name === 'string' && SECRET_NAME.test(name)
        ? { ...(row as object), value: MASK }
        : row
    })
  )
}

function redactTextRows(output: string): string {
  const kept: string[] = []
  let masking = false
  for (const line of output.split('\n')) {
    if (masking && !ROW_START.test(line)) {
      continue
    }
    const name = /[A-Za-z_]\w*/.exec(line)
    masking = name !== null && SECRET_NAME.test(name[0])
    kept.push(masking && name ? `${line.slice(0, name.index + name[0].length)}\t${MASK}` : line)
  }
  return kept.join('\n')
}
