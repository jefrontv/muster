// Splits a pasted shell command (bash quoting, $'...' and line continuations) into words.

const ANSI_ESCAPES: Record<string, string> = {
  n: '\n',
  t: '\t',
  r: '\r',
  '\\': '\\',
  "'": "'",
  '"': '"',
  a: '\x07',
  b: '\b',
  e: '\x1b',
  f: '\f',
  v: '\v',
  '0': '\0'
}

function readAnsiEscape(text: string, at: number): { value: string; next: number } {
  const ch = text[at]
  const hex = ch === 'x' ? /^[0-9a-fA-F]{1,2}/ : ch === 'u' ? /^[0-9a-fA-F]{1,4}/ : null
  if (hex) {
    const digits = hex.exec(text.slice(at + 1))?.[0]
    if (digits) {
      return {
        value: String.fromCodePoint(Number.parseInt(digits, 16)),
        next: at + 1 + digits.length
      }
    }
  }
  return { value: ANSI_ESCAPES[ch] ?? `\\${ch}`, next: at + 1 }
}

function readDoubleQuoted(text: string, start: number): { value: string; next: number } {
  let value = ''
  let i = start
  while (i < text.length && text[i] !== '"') {
    const next = text[i + 1] ?? ''
    if (text[i] === '\\' && '$`"\\\n'.includes(next)) {
      value += next === '\n' ? '' : next
      i += 2
    } else {
      value += text[i]
      i += 1
    }
  }
  return { value, next: i + 1 }
}

function readAnsiQuoted(text: string, start: number): { value: string; next: number } {
  let value = ''
  let i = start
  while (i < text.length && text[i] !== "'") {
    if (text[i] === '\\' && i + 1 < text.length) {
      const escape = readAnsiEscape(text, i + 1)
      value += escape.value
      i = escape.next
    } else {
      value += text[i]
      i += 1
    }
  }
  return { value, next: i + 1 }
}

export function splitShellWords(text: string): string[] {
  const words: string[] = []
  let word = ''
  let inWord = false
  let i = 0
  while (i < text.length) {
    const ch = text[i]
    if (ch === '\\') {
      const next = text[i + 1]
      if (next === '\r' && text[i + 2] === '\n') {
        i += 3
        continue
      }
      if (next !== undefined && next !== '\n') {
        word += next
        inWord = true
      }
      i += 2
      continue
    }
    let quoted: { value: string; next: number } | null = null
    if (ch === "'") {
      const end = text.indexOf("'", i + 1)
      const stop = end === -1 ? text.length : end
      quoted = { value: text.slice(i + 1, stop), next: stop + 1 }
    } else if (ch === '$' && text[i + 1] === "'") {
      quoted = readAnsiQuoted(text, i + 2)
    } else if (ch === '"') {
      quoted = readDoubleQuoted(text, i + 1)
    }
    if (quoted) {
      word += quoted.value
      inWord = true
      i = quoted.next
      continue
    }
    if (/\s/.test(ch)) {
      if (inWord) {
        words.push(word)
      }
      word = ''
      inWord = false
    } else {
      word += ch
      inWord = true
    }
    i += 1
  }
  if (inWord) {
    words.push(word)
  }
  return words
}
