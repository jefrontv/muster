// Builds the curl command an SSH workspace runs, and reads its "curl -i" output back.
import { quotePosixArgument } from '../../shared/request-curl'
import type { RequestMessage } from '../../shared/request-message'
import type { RequestHeader } from '../../shared/requests-types'

export function buildRemoteCurlCommand(
  message: RequestMessage,
  options: { timeoutMs: number; marker: string }
): string {
  const seconds = Math.max(1, Math.ceil(options.timeoutMs / 1000))
  const args = ['curl', '-sS', '-i', '-L', '--max-redirs', '10', '--max-time', String(seconds)]
  if (message.method === 'HEAD') {
    args.push('-I')
  } else {
    args.push('-X', message.method)
  }
  for (const [name, value] of message.headers) {
    // curl drops a header given as "Name:"; "Name;" sends it empty.
    args.push('-H', value === '' ? `${name};` : `${name}: ${value}`)
  }
  if (message.body !== null) {
    // --data-raw, unlike --data-binary, never reads a file for a leading "@".
    args.push('--data-raw', message.body)
  }
  args.push('-w', `\n${options.marker} %{http_code} %{time_total} %{size_download}`)
  args.push('--url', message.url)
  return args.map(quotePosixArgument).join(' ')
}

/** Keeps the start of a stream up to headLimit bytes plus its last tailLimit bytes. */
export function createOutputCapture(headLimit: number, tailLimit = 8192) {
  const head: Buffer[] = []
  let headBytes = 0
  let tail = Buffer.alloc(0)
  let total = 0
  return {
    push(chunk: Buffer): void {
      total += chunk.byteLength
      if (headBytes < headLimit) {
        const slice = chunk.subarray(0, headLimit - headBytes)
        head.push(slice)
        headBytes += slice.byteLength
      }
      const joined = Buffer.concat([tail, chunk])
      tail = joined.subarray(Math.max(0, joined.byteLength - tailLimit))
    },
    result(): RemoteCurlCapture {
      return { head: Buffer.concat(head), tail, total }
    }
  }
}

export type RemoteCurlCapture = { head: Buffer; tail: Buffer; total: number }

export type RemoteCurlResponse = {
  status: number
  statusText: string
  headers: RequestHeader[]
  body: Buffer
  /** The body was cut short of what curl printed. */
  truncated: boolean
  sizeBytes: number
  durationMs: number
}

const STATUS_LINE = /^HTTP\/[\d.]+\s+(\d{3})[^\S\r\n]*([^\r\n]*)/

type HeaderBlock = { status: number; statusText: string; headers: RequestHeader[]; end: number }

function readHeaderBlock(content: Buffer, start: number): HeaderBlock | null {
  const text = content.toString('latin1', start, Math.min(content.byteLength, start + 256 * 1024))
  const match = STATUS_LINE.exec(text)
  if (!match) {
    return null
  }
  const crlf = text.indexOf('\r\n\r\n')
  const lf = text.indexOf('\n\n')
  const useCrlf = crlf !== -1 && (lf === -1 || crlf < lf)
  const blockEnd = useCrlf ? crlf : lf
  const headerText = blockEnd === -1 ? text : text.slice(0, blockEnd)
  const headers = headerText
    .split(/\r?\n/)
    .slice(1)
    .map((line) => {
      const colon = line.indexOf(':')
      const name = colon === -1 ? line : line.slice(0, colon)
      const value = colon === -1 ? '' : line.slice(colon + 1).trim()
      // Header bytes are UTF-8 more often than Latin-1 in practice.
      return {
        name: name.trim(),
        value: Buffer.from(value, 'latin1').toString('utf8'),
        enabled: true
      }
    })
    .filter((header) => header.name.length > 0)
  const end = blockEnd === -1 ? content.byteLength : start + blockEnd + (useCrlf ? 4 : 2)
  return { status: Number(match[1]), statusText: match[2].trim(), headers, end }
}

function isInterimBlock(block: HeaderBlock): boolean {
  return (
    (block.status >= 100 && block.status < 200) ||
    (block.status >= 300 && block.status < 400) ||
    /connection established/i.test(block.statusText)
  )
}

/** Null when the marker is missing, i.e. curl failed before writing its summary. */
export function parseRemoteCurlOutput(
  capture: RemoteCurlCapture,
  marker: string,
  bodyLimit: number
): RemoteCurlResponse | null {
  const complete = capture.total <= capture.head.byteLength
  const markerBytes = Buffer.from(`\n${marker} `)
  const source = complete ? capture.head : capture.tail
  const markerAt = source.lastIndexOf(markerBytes)
  if (markerAt === -1) {
    return null
  }
  const [code, time, size] = source
    .subarray(markerAt + markerBytes.byteLength)
    .toString('utf8')
    .trim()
    .split(/\s+/)
  const content = complete ? capture.head.subarray(0, markerAt) : capture.head
  let block = readHeaderBlock(content, 0)
  if (!block) {
    return null
  }
  for (let hops = 0; hops < 20 && isInterimBlock(block); hops += 1) {
    const next = readHeaderBlock(content, block.end)
    if (!next) {
      break
    }
    block = next
  }
  const body = content.subarray(block.end)
  const shown = body.subarray(0, bodyLimit)
  return {
    status: Number(code) || block.status,
    statusText: block.statusText,
    headers: block.headers,
    body: shown,
    truncated: !complete || shown.byteLength < body.byteLength,
    sizeBytes: Number(size) || 0,
    durationMs: Math.round((Number(time) || 0) * 1000)
  }
}
