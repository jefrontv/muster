// {{name}} tokens in a field: for highlighting, and the unfinished {{ before the caret for autocomplete.

const TOKEN = /\{\{\s*([A-Za-z0-9_.-]+)\s*\}\}/g
const OPEN_BEFORE_CARET = /\{\{\s*([A-Za-z0-9_.-]*)$/
const CLOSE_AFTER_CARET = /^[A-Za-z0-9_.-]*\s*\}\}/

export type VariableSegment = { text: string; name?: string }

export function splitVariableTokens(text: string): VariableSegment[] {
  const segments: VariableSegment[] = []
  let last = 0
  for (const match of text.matchAll(TOKEN)) {
    const start = match.index ?? 0
    if (start > last) {
      segments.push({ text: text.slice(last, start) })
    }
    segments.push({ text: match[0], name: match[1] })
    last = start + match[0].length
  }
  if (last < text.length) {
    segments.push({ text: text.slice(last) })
  }
  return segments
}

export type VariableQuery = { start: number; query: string }

export function variableQueryAt(text: string, caret: number): VariableQuery | null {
  const match = OPEN_BEFORE_CARET.exec(text.slice(0, caret))
  return match ? { start: match.index, query: match[1] } : null
}

/** Length of a variable's rest and its closing braces right after the caret, so they are replaced too. */
export function variableTailLength(textAfterCaret: string): number {
  return CLOSE_AFTER_CARET.exec(textAfterCaret)?.[0].length ?? 0
}

export function insertVariable(
  text: string,
  query: VariableQuery,
  caret: number,
  name: string
): { text: string; caret: number } {
  const end = caret + variableTailLength(text.slice(caret))
  const token = `{{${name}}}`
  return {
    text: text.slice(0, query.start) + token + text.slice(end),
    caret: query.start + token.length
  }
}

/** Names starting with the query first, then names containing it. */
export function matchVariables(
  variables: Readonly<Record<string, string>>,
  query: string
): string[] {
  const needle = query.toLowerCase()
  const names = Object.keys(variables).sort((a, b) => a.localeCompare(b))
  const starts = names.filter((name) => name.toLowerCase().startsWith(needle))
  const contains = names.filter(
    (name) => !name.toLowerCase().startsWith(needle) && name.toLowerCase().includes(needle)
  )
  return [...starts, ...contains]
}
