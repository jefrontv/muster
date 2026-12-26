// The MCP stdio server: `initialize`, `tools/list`, `tools/call`, `ping`.
//
// Transport is newline-delimited JSON-RPC over a byte stream (site-mcp-jsonrpc.ts owns the
// framing); this module owns only the method semantics. It never touches process.stdin or
// process.stdout — the caller supplies a writer — so the whole protocol is testable as a
// string-in/string-out function.
//
// Frames are handled strictly in arrival order via a promise chain. MCP permits out-of-order
// responses, but serialising costs nothing here and makes both the log and the tests readable.

import { rememberSiteMcpClient } from './site-mcp-client-identity'
import type { SiteMcpContext } from './site-mcp-context'
import {
  createLineReader,
  encodeJsonRpcFrame,
  errorResponse,
  isPlainJsonObject,
  JSON_RPC_INTERNAL_ERROR,
  JSON_RPC_INVALID_PARAMS,
  JSON_RPC_METHOD_NOT_FOUND,
  parseJsonRpcFrame,
  successResponse,
  type JsonRpcId,
  type JsonRpcRequest,
  type JsonRpcResponse
} from './site-mcp-jsonrpc'
import {
  dispatchSiteMcpTool,
  findSiteMcpTool,
  listSiteMcpToolDescriptors,
  SITE_MCP_SERVER_NAME
} from './site-mcp-tools'

export const SITE_MCP_DEFAULT_PROTOCOL_VERSION = '2024-11-05'

/** Versions whose tools surface is identical to ours; anything else negotiates down to the default. */
const KNOWN_PROTOCOL_VERSIONS: readonly string[] = ['2024-11-05', '2025-03-26', '2025-06-18']

const SERVER_INSTRUCTIONS =
  'WordPress site import/deploy for the checkout you are working in. Omit `site` to target the current directory. Call preview_run before run_import_functions or run_deploy_functions; a deploy off a branch that matches no environment is refused unless you pass env= or confirm=true. Passwords are never returned and cannot be set here. A result with locked: true means SSH to that environment is locked after a failed login: stop, never retry it or fall back to raw ssh/scp/rsync, and ask the user to fix or unlock it in Muster. Waiting on the user (collect_plan_review, collect_setup_approval, wait_for_site_setup): each call holds about 25s and answers pending while they work. Pending is normal and can last many minutes, so call again straight away and never sleep, end your turn or ask in chat instead.'

const HIDDEN_TOOLS_INSTRUCTION =
  ' Not every tool is listed: call show_tools for WordPress and ACF fields, custom steps, environments, project setup, HTTP requests, Lighthouse, page databases and diagrams.'

export type SiteMcpServerOptions = {
  context: SiteMcpContext
  /** Receives one complete frame, newline included. */
  write: (frame: string) => void
  version?: string
}

export type SiteMcpServer = {
  /** Feed raw stdin. Frames are parsed and answered in order. */
  push: (chunk: string) => void
  /** Flush a trailing partial line at end-of-stream. */
  end: () => void
  /** Resolves once every frame received so far has been answered. */
  drain: () => Promise<void>
}

/** True only for a `tools/call` naming a tool that declared itself safe to run off the chain. */
function isConcurrentToolCall(request: JsonRpcRequest): boolean {
  if (request.method !== 'tools/call') {
    return false
  }
  const name = (request.params ?? {}).name
  return typeof name === 'string' && findSiteMcpTool(name)?.concurrent === true
}

/**
 * A progress token, when the client asked to be kept informed about this call.
 *
 * Per the spec it rides in `params._meta.progressToken` and may be a string or a number.
 */
function readProgressToken(params: Record<string, unknown>): string | number | null {
  const meta = params._meta
  if (!isPlainJsonObject(meta)) {
    return null
  }
  const token = meta.progressToken
  return typeof token === 'string' || typeof token === 'number' ? token : null
}

async function handleRequest(
  context: SiteMcpContext,
  request: JsonRpcRequest,
  version: string,
  notify: (notification: Record<string, unknown>) => void
): Promise<JsonRpcResponse | null> {
  const id: JsonRpcId = request.id ?? null
  // A notification carries no id and must never be answered, even to reject it.
  const isNotification = !('id' in request)
  const params = request.params ?? {}

  switch (request.method) {
    case 'initialize': {
      const requested = params.protocolVersion
      const negotiated =
        typeof requested === 'string' && KNOWN_PROTOCOL_VERSIONS.includes(requested)
          ? requested
          : SITE_MCP_DEFAULT_PROTOCOL_VERSION
      // Why remember the client: it is the only place the protocol names who is on the other end,
      // and a review that says which agent asked for it is far easier to act on than an anonymous
      // one. Purely informational — nothing is authorised on the strength of it.
      rememberSiteMcpClient(params.clientInfo)
      return successResponse(id, {
        protocolVersion: negotiated,
        capabilities: { tools: { listChanged: true } },
        serverInfo: { name: SITE_MCP_SERVER_NAME, version },
        instructions:
          context.allToolsListed?.() === false
            ? `${SERVER_INSTRUCTIONS}${HIDDEN_TOOLS_INSTRUCTION}`
            : SERVER_INSTRUCTIONS
      })
    }
    case 'ping':
      return successResponse(id, {})
    case 'tools/list':
      return successResponse(id, { tools: listSiteMcpToolDescriptors(context) })
    case 'tools/call': {
      const name = params.name
      if (typeof name !== 'string' || name.length === 0) {
        return errorResponse(id, JSON_RPC_INVALID_PARAMS, 'tools/call requires a tool name.')
      }
      const tool = findSiteMcpTool(name)
      if (!tool) {
        return errorResponse(id, JSON_RPC_INVALID_PARAMS, `Unknown tool: ${name}`, {
          available_tools: listSiteMcpToolDescriptors(context).map((descriptor) => descriptor.name)
        })
      }
      const rawArguments = params.arguments ?? {}
      if (!isPlainJsonObject(rawArguments)) {
        return errorResponse(id, JSON_RPC_INVALID_PARAMS, 'tools/call arguments must be an object.')
      }
      // Why per-call rather than a field on the shared context: the progress token belongs to this
      // one request. A tool that outlives a client's request timeout is cancelled with its work
      // still running, and the spec's only in-band way to say "still going" is a progress
      // notification — which clients MAY use to reset that clock. Absent token, absent emitter.
      const progressToken = readProgressToken(params)
      const callContext =
        progressToken === null
          ? context
          : {
              ...context,
              progress: (update: { message: string; progress: number }) =>
                notify({
                  jsonrpc: '2.0',
                  method: 'notifications/progress',
                  params: { progressToken, message: update.message, progress: update.progress }
                })
            }
      return successResponse(id, await dispatchSiteMcpTool(callContext, tool, rawArguments))
    }
    default:
      // Notifications we do not implement (notifications/initialized, notifications/cancelled)
      // land here and are correctly dropped.
      return isNotification
        ? null
        : errorResponse(id, JSON_RPC_METHOD_NOT_FOUND, `Unknown method: ${request.method}`)
  }
}

export function createSiteMcpServer(options: SiteMcpServerOptions): SiteMcpServer {
  const version = options.version ?? '0.0.0'
  let tail: Promise<void> = Promise.resolve()

  const respond = (response: JsonRpcResponse | null): void => {
    if (response) {
      options.write(encodeJsonRpcFrame(response))
    }
  }

  // Notifications are unsolicited frames: no id, never answered, and safe to write at any point
  // while a request is still in flight.
  const notify = (notification: Record<string, unknown>): void => {
    options.write(encodeJsonRpcFrame(notification as never))
  }

  // Opened groups last as long as this connection, which serves one agent.
  const context: SiteMcpContext = {
    ...options.context,
    shownToolGroups: new Set(),
    announceToolsChanged: () =>
      notify({ jsonrpc: '2.0', method: 'notifications/tools/list_changed' })
  }

  // One frame's failure must never poison the queue: a rejected link would skip every `.then`
  // after it and the server would go silent while the client waits forever.
  const enqueue = (work: () => Promise<void> | void): void => {
    tail = tail.then(work).catch(() => undefined)
  }

  // Why detached: `enqueue` answers frames in arrival order, which is the right default — but a
  // tool whose latency is a human holds the chain for as long as they take, stalling every later
  // call behind it. Those tools run off-chain; ordering still holds for everything else.
  const runFrame = async (request: JsonRpcRequest): Promise<void> => {
    try {
      respond(await handleRequest(context, request, version, notify))
    } catch (error) {
      // Belt and braces: dispatchSiteMcpTool already converts tool failures into isError
      // results, so reaching this means a protocol-level bug. Answer it rather than die.
      if ('id' in request) {
        respond(
          errorResponse(
            request.id ?? null,
            JSON_RPC_INTERNAL_ERROR,
            error instanceof Error ? error.message : String(error)
          )
        )
      }
    }
  }

  const reader = createLineReader((line) => {
    const frame = parseJsonRpcFrame(line)
    if (!frame.ok) {
      enqueue(() => {
        respond(frame.response)
      })
      return
    }
    const { request } = frame
    if (isConcurrentToolCall(request)) {
      void runFrame(request)
      return
    }
    enqueue(() => runFrame(request))
  })

  return {
    push(chunk) {
      reader.push(chunk)
    },
    end() {
      reader.end()
    },
    drain() {
      return tail
    }
  }
}
