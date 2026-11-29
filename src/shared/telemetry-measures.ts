// Buckets and failure classes shared by every Muster usage event, so the dashboard can compare
// events without converting between scales. Exact numbers and error messages never leave the app.

import { z } from 'zod'

export const DURATION_BUCKETS = ['lt1s', '1to5s', '5to30s', '30to120s', '2to10m', 'gt10m'] as const
export const durationBucketSchema = z.enum(DURATION_BUCKETS)
export type DurationBucket = z.infer<typeof durationBucketSchema>

export function durationBucket(ms: number): DurationBucket {
  const seconds = ms / 1000
  if (seconds < 1) {
    return 'lt1s'
  }
  if (seconds < 5) {
    return '1to5s'
  }
  if (seconds < 30) {
    return '5to30s'
  }
  if (seconds < 120) {
    return '30to120s'
  }
  return seconds < 600 ? '2to10m' : 'gt10m'
}

// Session length runs to hours, past the top of DURATION_BUCKETS.
export const SESSION_LENGTH_BUCKETS = ['lt1m', '1to10m', '10to60m', '1to4h', 'gt4h'] as const
export const sessionLengthBucketSchema = z.enum(SESSION_LENGTH_BUCKETS)
export type SessionLengthBucket = z.infer<typeof sessionLengthBucketSchema>

export function sessionLengthBucket(ms: number): SessionLengthBucket {
  const minutes = ms / 60_000
  if (minutes < 1) {
    return 'lt1m'
  }
  if (minutes < 10) {
    return '1to10m'
  }
  if (minutes < 60) {
    return '10to60m'
  }
  return minutes < 240 ? '1to4h' : 'gt4h'
}

export const COUNT_BUCKETS = ['0', '1', '2to5', '6to20', 'gt20'] as const
export const countBucketSchema = z.enum(COUNT_BUCKETS)
export type CountBucket = z.infer<typeof countBucketSchema>

export function countBucket(count: number): CountBucket {
  if (count <= 0) {
    return '0'
  }
  if (count === 1) {
    return '1'
  }
  if (count <= 5) {
    return '2to5'
  }
  return count <= 20 ? '6to20' : 'gt20'
}

export const SIZE_BUCKETS = ['lt100kb', '100kbto1mb', '1to4mb', 'gt4mb'] as const
export const sizeBucketSchema = z.enum(SIZE_BUCKETS)
export type SizeBucket = z.infer<typeof sizeBucketSchema>

export function sizeBucket(bytes: number): SizeBucket {
  if (bytes < 100 * 1024) {
    return 'lt100kb'
  }
  if (bytes < 1024 * 1024) {
    return '100kbto1mb'
  }
  return bytes <= 4 * 1024 * 1024 ? '1to4mb' : 'gt4mb'
}

export const FAILURE_CLASSES = [
  'auth',
  'network',
  'timeout',
  'not_found',
  'conflict',
  'permission',
  'tool_missing',
  'cancelled',
  'other'
] as const
export const failureClassSchema = z.enum(FAILURE_CLASSES)
export type FailureClass = z.infer<typeof failureClassSchema>

const NETWORK_CODES = new Set([
  'ENOTFOUND',
  'EAI_AGAIN',
  'ECONNREFUSED',
  'ECONNRESET',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'EPIPE'
])

function readField(error: unknown, key: string): string {
  if (typeof error !== 'object' || error === null) {
    return ''
  }
  const value = (error as Record<string, unknown>)[key]
  return typeof value === 'string' ? value : ''
}

// Order matters: "Permission denied (publickey)" is an SSH auth failure, not a file permission one.
const MESSAGE_RULES: readonly [FailureClass, RegExp][] = [
  ['cancelled', /\b(cancel(l)?ed|aborted)\b/],
  [
    'auth',
    /authenticat|permission denied \(publickey|unauthori[sz]ed|\b401\b|invalid credentials|bad password|access denied for user/
  ],
  [
    'tool_missing',
    /command not found|not installed|is not recognized as|no such file or directory.*spawn|spawn .* enoent/
  ],
  ['timeout', /timed? ?out|timeout/],
  [
    'network',
    /could not resolve|getaddrinfo|connection (refused|reset|closed)|econn(refused|reset)|enotfound|network|socket hang up|unreachable/
  ],
  ['permission', /permission denied|not permitted|forbidden|\b403\b|read-only file system/],
  ['not_found', /not found|no such file|does not exist|\b404\b/],
  ['conflict', /already (exists|taken|in use)|conflict|non-fast-forward|rejected|locked/]
]

/** Maps an error to a coarse class; the message is only read here and never sent. */
export function classifyFailure(error: unknown): FailureClass {
  const name = readField(error, 'name')
  const code = readField(error, 'code').toUpperCase()
  const syscall = readField(error, 'syscall')
  const message = (
    error instanceof Error ? error.message : typeof error === 'string' ? error : ''
  ).toLowerCase()
  if (name === 'AbortError' || code === 'ABORT_ERR') {
    return 'cancelled'
  }
  if (code === 'ENOENT' && syscall.startsWith('spawn')) {
    return 'tool_missing'
  }
  if (code === 'ETIMEDOUT') {
    return 'timeout'
  }
  if (NETWORK_CODES.has(code)) {
    return 'network'
  }
  if (code === 'EACCES' || code === 'EPERM' || code === 'EROFS') {
    return 'permission'
  }
  if (code === 'ENOENT') {
    return 'not_found'
  }
  if (code === 'EEXIST') {
    return 'conflict'
  }
  return MESSAGE_RULES.find(([, pattern]) => pattern.test(message))?.[0] ?? 'other'
}
