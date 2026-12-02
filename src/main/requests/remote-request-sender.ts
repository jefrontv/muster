// Runs a request with curl on the workspace's SSH host, so localhost means the server.
import { randomUUID } from 'node:crypto'
import type { ClientChannel } from 'ssh2'
import type { RequestMessage } from '../../shared/request-message'
import type { RequestSendResult } from '../../shared/requests-types'
import { getSshConnectionManager } from '../ipc/ssh'
import { requestErrorResult, validateRequestUrl } from './local-request-sender'
import { buildRemoteCurlCommand, createOutputCapture, parseRemoteCurlOutput } from './remote-curl'
import { decodeResponseBody, REQUEST_DISPLAY_BODY_BYTES } from './request-response-body'

const HEADER_ROOM_BYTES = 256 * 1024
const STDERR_LIMIT = 4096

type ChannelOutcome = { exitCode: number | null; stderr: string }

function collectChannel(
  channel: ClientChannel,
  capture: ReturnType<typeof createOutputCapture>,
  signal: AbortSignal
): Promise<ChannelOutcome> {
  return new Promise((resolve) => {
    let stderr = ''
    let exitCode: number | null = null
    let settled = false
    const finish = (): void => {
      if (!settled) {
        settled = true
        signal.removeEventListener('abort', onAbort)
        resolve({ exitCode, stderr })
      }
    }
    const onAbort = (): void => {
      channel.close()
      finish()
    }
    signal.addEventListener('abort', onAbort)
    channel.on('data', (data: Buffer | string) => capture.push(Buffer.from(data)))
    channel.stderr.on('data', (data: Buffer | string) => {
      stderr = (stderr + data.toString()).slice(0, STDERR_LIMIT)
    })
    channel.on('exit', (code: number | null) => {
      exitCode = typeof code === 'number' ? code : exitCode
    })
    channel.on('error', (error: Error) => {
      stderr ||= error.message
      finish()
    })
    channel.on('close', (code?: number | null) => {
      exitCode = typeof code === 'number' ? code : exitCode
      finish()
    })
  })
}

export function describeRemoteCurlFailure(outcome: ChannelOutcome): string {
  if (outcome.exitCode === 127) {
    return 'curl is not installed on the SSH host.'
  }
  const message = outcome.stderr.replace(/^curl:\s*\(\d+\)\s*/m, '').trim()
  return message || `curl on the SSH host exited with code ${outcome.exitCode ?? 'unknown'}.`
}

export async function sendRemoteRequest(
  connectionId: string,
  message: RequestMessage,
  options: { signal: AbortSignal; timeoutMs: number; bodyLimit?: number }
): Promise<RequestSendResult> {
  const started = performance.now()
  const elapsed = (): number => Math.round(performance.now() - started)
  const invalid = validateRequestUrl(message.url)
  if (invalid) {
    return requestErrorResult(invalid, 0)
  }
  const connection = getSshConnectionManager()?.getConnection(connectionId)
  if (!connection || connection.getState().status !== 'connected') {
    return requestErrorResult('The SSH host for this workspace is not connected.', 0)
  }
  const bodyLimit = options.bodyLimit ?? REQUEST_DISPLAY_BODY_BYTES
  const marker = `__MUSTER_REQUEST_${randomUUID().replace(/-/g, '')}__`
  const command = buildRemoteCurlCommand(message, { timeoutMs: options.timeoutMs, marker })
  const channel = await connection.exec(command, { signal: options.signal })
  const capture = createOutputCapture(bodyLimit + HEADER_ROOM_BYTES)
  const outcome = await collectChannel(channel, capture, options.signal)
  if (options.signal.aborted) {
    throw options.signal.reason ?? new Error('Cancelled')
  }
  const parsed = parseRemoteCurlOutput(capture.result(), marker, bodyLimit)
  if (!parsed || (outcome.exitCode !== 0 && outcome.exitCode !== null && parsed.status === 0)) {
    return requestErrorResult(describeRemoteCurlFailure(outcome), elapsed())
  }
  const contentType = parsed.headers.find((h) => h.name.toLowerCase() === 'content-type')?.value
  return {
    status: parsed.status,
    statusText: parsed.statusText,
    durationMs: parsed.durationMs || elapsed(),
    sizeBytes: parsed.sizeBytes,
    headers: parsed.headers,
    body: { text: decodeResponseBody(parsed.body, contentType), truncated: parsed.truncated }
  }
}
