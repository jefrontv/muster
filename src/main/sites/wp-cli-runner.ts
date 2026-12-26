// WP-CLI, local and remote, behind ocsites' read-safety list (mcp_server.py:776-995).
//
// The posture is read-safe by default: a verb/subcommand pair on the allowlist runs freely, and
// anything else — including everything that writes — needs an explicit opt-in from the caller.
// Three verbs are refused even with the opt-in because they execute arbitrary PHP.
//
// Arguments are validated for shell metacharacters AND quoted with quoteShellArgument on the way
// out. Both layers are load-bearing: the local path spawns argv directly (no shell) while the
// remote path must build one command string for the server's shell, so the quoting is what keeps a
// crafted argument a single argument there.

import { streamCommand, type StreamCommandResult } from '../lib/stream-command'
import type { SiteLocalStack } from '../../shared/site-types'
import type { WpCliResult, WpCliSafetyVerdict } from '../../shared/site-tool-types'
import {
  buildLocalWpCliSpawn,
  ddevWpCliSpawnError,
  type LocalWpCliSpawn
} from './local-wp-cli-command'
import { createLocalWpHost } from './localwp-host'
import { buildLocalWpWpEnv } from './localwp-wp-cli-environment'
import { redactWpConfigOutput } from './wp-config-secret-redaction'
import {
  quoteShellArgument,
  SiteRunCancelledError,
  SiteRunStepError,
  type SiteExecResult,
  type SiteSshSession
} from './pipeline-contract'

export const WP_CLI_STEP = 'wp-cli'
const WP_BINARY = 'wp'

/** Caps ported verbatim: a huge `wp db export -` would otherwise flood the caller. */
export const WP_CLI_MAX_OUTPUT_CHARS = 50_000
export const WP_CLI_MIN_OUTPUT_CHARS = 1_000
export const WP_CLI_MAX_ARGS = 30
export const WP_CLI_DEFAULT_TIMEOUT_MS = 60_000
const WP_CLI_MIN_TIMEOUT_MS = 5_000
const WP_CLI_MAX_TIMEOUT_MS = 120_000

/**
 * Verb → subcommands that only read. The subcommand is the first positional argument after the
 * verb; two-word forms ('cron event list') are matched as a pair.
 */
const WP_READ_ALLOWLIST: Record<string, readonly string[]> = {
  option: ['get', 'list', 'pluck'],
  // Parent commands as leaf pairs only: 'meta' alone also admitted `meta update` and `meta delete`.
  user: ['list', 'get', 'meta get', 'meta list', 'meta pluck'],
  plugin: ['list', 'status', 'is-active', 'is-installed', 'path', 'search', 'verify-checksums'],
  theme: ['list', 'status', 'is-active', 'is-installed', 'path', 'get', 'mod get', 'mod list'],
  post: ['list', 'get', 'meta get', 'meta list', 'meta pluck', 'url'],
  page: ['list', 'get'],
  term: ['list', 'get'],
  site: ['list'],
  core: ['version', 'check-update', 'is-installed', 'verify-checksums'],
  db: ['tables', 'size', 'check', 'search', 'prefix'],
  menu: ['list'],
  role: ['list', 'exists'],
  // Not 'structure': it sets the permalink structure.
  rewrite: ['list'],
  config: ['list', 'get', 'has', 'path'],
  cli: ['version', 'info', 'alias list', 'alias get', 'param-dump', 'completions'],
  transient: ['list', 'get'],
  cron: ['event list', 'schedule list', 'test'],
  comment: ['list', 'get', 'count'],
  sidebar: ['list'],
  widget: ['list'],
  language: ['core list', 'plugin list', 'theme list']
}

/** Arbitrary code execution: refused even with the write opt-in. */
const WP_HARD_BANNED: readonly string[] = ['eval', 'eval-file', 'shell']

/** Shell metacharacters. Defence in depth — the quoting below already neutralises these. */
const DANGEROUS_ARGUMENT = /[;`$<>|&]|\$\(|\)\$|\$\{/

/**
 * Global flags that repoint WP-CLI at another install, load or run caller-chosen PHP, or reach
 * another host. Matched by name, `=value` or not: `--exec=<php>` runs code before any command.
 */
const FORBIDDEN_FLAGS: readonly string[] = [
  '--path',
  '--url',
  '--require',
  '--exec',
  '--ssh',
  '--http'
]

/** Null when the argument is safe to forward. Shared by eval-file extra args. */
export function wpCliArgLooksDangerous(argument: string): string | null {
  if (DANGEROUS_ARGUMENT.test(argument)) {
    return `Argument contains shell metacharacters: ${argument}`
  }
  const flag = argument.split('=', 1)[0]
  const forbidden = FORBIDDEN_FLAGS.find((name) => flag === name)
  if (forbidden) {
    return `Refusing a caller-supplied ${forbidden} flag.`
  }
  if (argument.startsWith('--debug')) {
    return 'Refusing --debug flags.'
  }
  return null
}

/** WP-CLI lets the last flag win, so `--no-dry-run` or `--dry-run=` would turn it off again. */
function isDryRun(args: readonly string[]): boolean {
  const flags = args.filter((argument) => /^--(no-)?dry-run(=|$)/.test(argument))
  return flags.length > 0 && flags.every((flag) => flag === '--dry-run')
}

export function checkWpCliSafety(
  args: readonly string[],
  allowWrites: boolean
): WpCliSafetyVerdict {
  if (args.length === 0) {
    return { allowed: false, reason: 'No WP-CLI verb supplied.' }
  }
  if (args.length > WP_CLI_MAX_ARGS) {
    return {
      allowed: false,
      reason: `Too many arguments (${args.length} > ${WP_CLI_MAX_ARGS}) — refusing to forward.`
    }
  }
  for (const argument of args) {
    if (typeof argument !== 'string') {
      return { allowed: false, reason: 'Every WP-CLI argument must be a string.' }
    }
    const unsafe = wpCliArgLooksDangerous(argument)
    if (unsafe) {
      return { allowed: false, reason: unsafe }
    }
  }

  // WP-CLI accepts flags anywhere, so args[0] may not be the verb.
  const words = args.filter((argument) => !argument.startsWith('-'))
  const [verb = args[0], sub = '', leaf = ''] = words
  if (verb.startsWith('@')) {
    return { allowed: false, reason: 'Refusing a WP-CLI alias: it runs against another install.' }
  }
  if (WP_HARD_BANNED.includes(verb)) {
    return {
      allowed: false,
      reason:
        `\`wp ${verb}\` is never allowed: it executes arbitrary code on the target. ` +
        'Use update_wp_fields for ACF values or wp_eval_file for a one-shot PHP file.'
    }
  }

  const allowed = WP_READ_ALLOWLIST[verb] ?? []
  if (allowed.includes(sub) || allowed.includes(`${sub} ${leaf}`)) {
    return { allowed: true, reason: 'Read-only allowlist match.' }
  }
  // ocsites' one special case: a dry run of search-replace reports without touching a row.
  if (verb === 'search-replace' && isDryRun(args)) {
    return { allowed: true, reason: 'search-replace with --dry-run performs no writes.' }
  }
  if (allowWrites) {
    return { allowed: true, reason: 'Outside the read-only allowlist; writes explicitly allowed.' }
  }
  return {
    allowed: false,
    reason:
      `\`wp ${[verb, sub].filter(Boolean).join(' ')}\` is not on the read-only allowlist. ` +
      'Re-run with allowWrites once the user has agreed to a change.'
  }
}

export type WpCliRequest = {
  args: readonly string[]
  allowWrites: boolean
  /** Clamped to 5–120 s, as in ocsites. */
  timeoutMs?: number
  /** Per-stream output limit (1,000–50,000 chars). Defaults to WP_CLI_MAX_OUTPUT_CHARS. */
  maxOutputChars?: number
  /** Keep the tail of stdout/stderr rather than the head when truncated. */
  tail?: boolean
  signal?: AbortSignal
}

export type LocalWpCliRequest = WpCliRequest & {
  /** The WordPress root; WP-CLI is spawned here and bootstraps the site's own wp-config.php. */
  cwd: string
  /** LocalWP per-site socket. When set, WP-CLI runs under Local's PHP so it can reach the socket. */
  dbSocket?: string
  /** The site's stack; 'ddev' runs `ddev wp` in the container. Absent means the host `wp`. */
  localStack?: SiteLocalStack
}

/** Resolves LocalWP's PHP/socket environment; injected so tests need no Local.app. */
export type LocalWpEnvResolver = (socketPath: string) => Promise<Record<string, string> | null>

const blockedResult = (
  location: 'local' | 'remote',
  environment: string | null,
  verdict: WpCliSafetyVerdict
): WpCliResult => ({
  location,
  blocked: true,
  safetyReason: verdict.reason,
  command: '',
  code: -1,
  stdout: '',
  stderr: '',
  stdoutTruncated: false,
  stderrTruncated: false,
  environment
})

export async function runLocalWpCli(
  request: LocalWpCliRequest,
  resolveLocalWpEnv: LocalWpEnvResolver = (socketPath) =>
    buildLocalWpWpEnv(createLocalWpHost(), socketPath)
): Promise<WpCliResult> {
  const verdict = checkWpCliSafety(request.args, request.allowWrites)
  if (!verdict.allowed) {
    return blockedResult('local', null, verdict)
  }
  const args = [...request.args]
  const socketPath = request.dbSocket?.trim() ?? ''
  const localWpEnv = socketPath.length > 0 ? await resolveLocalWpEnv(socketPath) : null
  const localStack = request.localStack ?? 'plain'
  let spawn: LocalWpCliSpawn
  try {
    spawn = buildLocalWpCliSpawn({
      localStack,
      wpDir: request.cwd,
      args,
      env: {
        ...(localWpEnv ?? process.env),
        // A benign PHP warning from a messy wp-config must not be read as command output.
        WP_CLI_PHP_ARGS: '-d error_reporting=E_ERROR -d display_errors=0'
      }
    })
  } catch (error) {
    throw new SiteRunStepError(WP_CLI_STEP, error instanceof Error ? error.message : String(error))
  }
  let result: StreamCommandResult
  try {
    result = await streamCommand(spawn.command, spawn.args, {
      cwd: spawn.cwd,
      env: spawn.env,
      timeoutMs: clampTimeout(request.timeoutMs),
      ...(request.signal ? { signal: request.signal } : {})
    })
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new SiteRunCancelledError()
    }
    const detail = error instanceof Error ? error.message : String(error)
    throw new SiteRunStepError(
      WP_CLI_STEP,
      localStack === 'ddev'
        ? ddevWpCliSpawnError(spawn.cwd, detail)
        : `WP-CLI (\`wp\`) could not be run in ${request.cwd}: ${detail}`
    )
  }
  return finish(
    'local',
    null,
    verdict,
    buildLocalCommandLine(localStack, args),
    // Before finish() clips it: a clipped row can lose the name that marks it secret.
    { ...result, stdout: redactWpConfigOutput(args, result.stdout) },
    request.maxOutputChars,
    request.tail
  )
}

export type RemoteWpCliRequest = WpCliRequest & {
  /** Remote WordPress root, as configured on the environment. */
  rootPath: string
  environment: string
}

export async function runRemoteWpCli(
  session: SiteSshSession,
  request: RemoteWpCliRequest
): Promise<WpCliResult> {
  const verdict = checkWpCliSafety(request.args, request.allowWrites)
  if (!verdict.allowed) {
    return blockedResult('remote', request.environment, verdict)
  }
  const command = buildRemoteWpCliCommand(request.rootPath, request.args)
  let result: SiteExecResult
  try {
    result = await session.exec(command, { timeoutMs: clampTimeout(request.timeoutMs) })
  } catch (error) {
    if (error instanceof SiteRunCancelledError) {
      throw error
    }
    const detail = error instanceof Error ? error.message : String(error)
    throw new SiteRunStepError(WP_CLI_STEP, `Remote WP-CLI failed: ${detail}`)
  }
  return finish(
    'remote',
    request.environment,
    verdict,
    command,
    { ...result, stdout: redactWpConfigOutput(request.args, result.stdout) },
    request.maxOutputChars,
    request.tail
  )
}

/**
 * `cd <root> && wp --no-color <args>` with every part single-quoted. The root comes from user
 * config and the arguments from a caller, so neither may reach the remote shell unquoted.
 */
export function buildRemoteWpCliCommand(rootPath: string, args: readonly string[]): string {
  const root = rootPath.trim().replace(/\/+$/, '') || '.'
  const quoted = args.map(quoteShellArgument).join(' ')
  return `cd ${quoteShellArgument(root)} && ${WP_BINARY} --no-color ${quoted}`.trim()
}

/** Purely for display and audit: what a shell would have needed to reproduce the local run. */
function buildLocalCommandLine(localStack: SiteLocalStack, args: readonly string[]): string {
  const prefix = localStack === 'ddev' ? ['ddev', WP_BINARY] : [WP_BINARY]
  return [...prefix, ...args].map(quoteShellArgument).join(' ')
}

function clampOutputChars(maxOutputChars: number | undefined): number {
  if (maxOutputChars === undefined) {
    return WP_CLI_MAX_OUTPUT_CHARS
  }
  return Math.min(
    Math.max(Math.trunc(maxOutputChars), WP_CLI_MIN_OUTPUT_CHARS),
    WP_CLI_MAX_OUTPUT_CHARS
  )
}

function finish(
  location: 'local' | 'remote',
  environment: string | null,
  verdict: WpCliSafetyVerdict,
  command: string,
  result: { code: number; stdout: string; stderr: string },
  maxOutputChars?: number,
  tail = false
): WpCliResult {
  const limit = clampOutputChars(maxOutputChars)
  const slice = (text: string): string =>
    text.length <= limit ? text : tail ? text.slice(-limit) : text.slice(0, limit)
  const stdout = slice(result.stdout)
  const stderr = slice(result.stderr)
  return {
    location,
    blocked: false,
    safetyReason: verdict.reason,
    command,
    code: result.code,
    stdout,
    stderr,
    stdoutTruncated: stdout.length < result.stdout.length,
    stderrTruncated: stderr.length < result.stderr.length,
    environment
  }
}

function clampTimeout(timeoutMs: number | undefined): number {
  const requested = timeoutMs && timeoutMs > 0 ? timeoutMs : WP_CLI_DEFAULT_TIMEOUT_MS
  return Math.min(Math.max(requested, WP_CLI_MIN_TIMEOUT_MS), WP_CLI_MAX_TIMEOUT_MS)
}
