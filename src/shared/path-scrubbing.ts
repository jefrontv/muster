// Scrubs local and remote filesystem paths, emails and machine identity out of
// free text before it leaves the machine (diagnostic bundles, crash uploads).

const REPLACEMENT = '[path]'
// Why: stack frames stay useful with their file name and line, which name no user or project.
const CODE_FILE_BASENAME = /\.(?:[cm]?[jt]sx?|node|asar|json|html|css)$/i
const LINE_COLUMN_SUFFIX = /(?::\d+)+$/

const SEG = String.raw`[^\s/\\"'\`<>|()]+`
const SEG_WITH_SPACES = `${SEG}(?: ${SEG})*`

// Lookbehinds skip URL paths (host already precedes them) and relative fragments like and/or.
const FILE_URL = /file:\/\/[^\s"'`<>()]*/gi
const POSIX_PATH = new RegExp(`(?<![\\w:/.~-])/(?:${SEG_WITH_SPACES}/)+${SEG}/?`, 'g')
const HOME_PATH = new RegExp(`(?<![\\w~/])~/(?:${SEG_WITH_SPACES}/)*${SEG}/?`, 'g')
const WINDOWS_PATH = new RegExp(
  `(?<![\\w])[A-Za-z]:[\\\\/](?:${SEG_WITH_SPACES}[\\\\/])*(?:${SEG})?`,
  'g'
)
const UNC_PATH = new RegExp(`\\\\\\\\${SEG}(?:\\\\${SEG_WITH_SPACES})+`, 'g')
// Why: the lookbehind anchors matches to token starts; without it a long run of word chars scans quadratically.
const EMAIL = /(?<![A-Za-z0-9._%+-])[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g

function replacePath(match: string): string {
  const trimmed = match.replace(/[\\/]+$/, '')
  const basename = trimmed.split(/[\\/]/).pop() ?? ''
  return CODE_FILE_BASENAME.test(basename.replace(LINE_COLUMN_SUFFIX, ''))
    ? `${REPLACEMENT}/${basename}`
    : REPLACEMENT
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export type PathScrubOptions = {
  /** Username, hostname and similar values to blank wherever they appear as a whole word. */
  readonly identityLiterals?: readonly string[]
}

export function scrubPrivateText(input: string, options: PathScrubOptions = {}): string {
  if (input.length === 0) {
    return input
  }
  let out = input
    .replace(FILE_URL, `file://${REPLACEMENT}`)
    .replace(UNC_PATH, replacePath)
    .replace(WINDOWS_PATH, replacePath)
    .replace(HOME_PATH, replacePath)
    .replace(POSIX_PATH, replacePath)
    .replace(EMAIL, '[email]')
  for (const literal of options.identityLiterals ?? []) {
    // Why: short names like "dev" would blank ordinary words and make bundles unreadable.
    if (literal.length < 3) {
      continue
    }
    out = out.replace(new RegExp(`(?<![\\w])${escapeRegExp(literal)}(?![\\w])`, 'gi'), '[user]')
  }
  return out
}

/** Recursively scrubs every string in a JSON-shaped value; keys are kept. */
export function scrubPrivateValue(value: unknown, options: PathScrubOptions = {}): unknown {
  if (typeof value === 'string') {
    return scrubPrivateText(value, options)
  }
  if (Array.isArray(value)) {
    return value.map((entry) => scrubPrivateValue(entry, options))
  }
  if (value !== null && typeof value === 'object' && !(value instanceof Date)) {
    const out: Record<string, unknown> = {}
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      out[key] = scrubPrivateValue(entry, options)
    }
    return out
  }
  return value
}
