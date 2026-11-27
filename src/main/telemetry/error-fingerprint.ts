import { createHash } from 'node:crypto'
import { scrubPrivateText } from '../../shared/path-scrubbing'

const TOP_FRAMES = 5
// "at fn (file:line:col)" or "at file:line:col"; V8 and the renderer's Chromium share this shape.
const FRAME = /^\s*at\s+(?:(.*?)\s+\()?(.*?)(?::\d+){0,2}\)?\s*$/

function frameKey(line: string): string | null {
  const match = FRAME.exec(line)
  if (!match) {
    return null
  }
  const fn = (match[1] ?? '<anonymous>').replace(/^async\s+/, '')
  // Basename only and no line numbers, so one bug keeps one fingerprint across installs and builds.
  const location =
    scrubPrivateText(match[2] ?? '')
      .split(/[\\/]/)
      .pop() ?? ''
  return `${fn}@${location.replace(/:\d+(?::\d+)?$/, '')}`
}

/** 16 hex chars; the frames are hashed so nothing in them is ever sent. */
export function errorFingerprint(parts: {
  name?: string
  stack?: string
  extra?: string[]
}): string {
  const frames = (parts.stack ?? '')
    .split('\n')
    .map(frameKey)
    .filter((key): key is string => key !== null)
    .slice(0, TOP_FRAMES)
  const material = [parts.name ?? 'Error', ...frames, ...(parts.extra ?? [])].join('\n')
  return createHash('sha256').update(material).digest('hex').slice(0, 16)
}
