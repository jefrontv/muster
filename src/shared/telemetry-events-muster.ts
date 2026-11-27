// Muster-specific usage events, kept apart from the inherited Orca roster in telemetry-events.ts.
// Same rules: closed enums, buckets and booleans only; never paths, names, URLs or free text.

import { z } from 'zod'

export const DURATION_BUCKETS = ['<1m', '1-10m', '10-60m', '1-4h', '4h+'] as const
export const durationBucketSchema = z.enum(DURATION_BUCKETS)
export type DurationBucket = z.infer<typeof durationBucketSchema>

export const COUNT_BUCKETS = ['0', '1', '2-5', '6-20', '21+'] as const
export const countBucketSchema = z.enum(COUNT_BUCKETS)
export type CountBucket = z.infer<typeof countBucketSchema>

export const SIZE_BUCKETS = ['<100KB', '100KB-1MB', '1-4MB', '4MB+'] as const
export const sizeBucketSchema = z.enum(SIZE_BUCKETS)
export type SizeBucket = z.infer<typeof sizeBucketSchema>

export const TOP_LEVEL_VIEW_VALUES = [
  'terminal',
  'settings',
  'tasks',
  'activity',
  'automations',
  'space',
  'skills',
  'sites',
  'mobile',
  'chat',
  'bots',
  'pages'
] as const
const topLevelViewSchema = z.enum(TOP_LEVEL_VIEW_VALUES)

const gitProviderSchema = z.enum(['github', 'bitbucket', 'gitlab', 'other', 'none'])
const setupResultSchema = z.enum(['ok', 'failed', 'cancelled'])

export const ERROR_CAPTURE_PROCESSES = ['main', 'renderer', 'utility', 'gpu', 'other'] as const
export const ERROR_CAPTURE_KINDS = [
  'uncaught_exception',
  'unhandled_rejection',
  'render_process_gone',
  'child_process_gone',
  'react_boundary',
  'renderer_error'
] as const
export type ErrorCaptureKind = (typeof ERROR_CAPTURE_KINDS)[number]
export const ERROR_CAPTURE_REASONS = [
  'crashed',
  'oom',
  'killed',
  'abnormal_exit',
  'launch_failed',
  'integrity_failure',
  'memory_eviction',
  'error',
  'other'
] as const
// Hash of scrubbed top stack frames (see error-fingerprint.ts); never the frames themselves.
export const errorFingerprintSchema = z.string().regex(/^[0-9a-f]{16}$/)

const appSessionEndedSchema = z.object({ duration_bucket: durationBucketSchema }).strict()

const viewSwitchedSchema = z.object({ to: topLevelViewSchema, from: topLevelViewSchema }).strict()

const siteReposLinkedSchema = z
  .object({ count_bucket: countBucketSchema, result: setupResultSchema })
  .strict()

const siteSetupStartedSchema = z.object({ entry: z.enum(['deep_link', 'manual']) }).strict()

const siteSetupFinishedSchema = z
  .object({ result: setupResultSchema, clone_provider: gitProviderSchema })
  .strict()

const pageCreatedSchema = z
  .object({ kind: z.enum(['page', 'folder', 'diagram', 'database']) })
  .strict()

const botsSidecarStartedSchema = z
  .object({ duration_bucket: durationBucketSchema, restart_count_bucket: countBucketSchema })
  .strict()

const botsSidecarFailedSchema = z
  .object({
    error_class: z.enum(['spawn_failed', 'exited', 'health_timeout', 'other']),
    restart_count_bucket: countBucketSchema
  })
  .strict()

const updateCheckResultSchema = z
  .object({
    result: z.enum(['available', 'not_available', 'error']),
    user_initiated: z.boolean()
  })
  .strict()

const updateInstalledSchema = z
  .object({
    // Semver only, so the field cannot carry anything but a version.
    from_version: z.string().regex(/^\d{1,4}\.\d{1,4}\.\d{1,4}(?:-[0-9A-Za-z.]{1,24})?$/),
    result: z.enum(['ok'])
  })
  .strict()

const errorCapturedSchema = z
  .object({
    process: z.enum(ERROR_CAPTURE_PROCESSES),
    kind: z.enum(ERROR_CAPTURE_KINDS),
    reason: z.enum(ERROR_CAPTURE_REASONS),
    fingerprint: errorFingerprintSchema
  })
  .strict()

const diagnosticsUploadedSchema = z
  .object({ source: z.enum(['settings', 'crash_dialog']), size_bucket: sizeBucketSchema })
  .strict()

export const musterEventSchemas = {
  app_session_ended: appSessionEndedSchema,
  view_switched: viewSwitchedSchema,
  site_repos_linked: siteReposLinkedSchema,
  site_setup_started: siteSetupStartedSchema,
  site_setup_finished: siteSetupFinishedSchema,
  page_created: pageCreatedSchema,
  bots_sidecar_started: botsSidecarStartedSchema,
  bots_sidecar_failed: botsSidecarFailedSchema,
  update_check_result: updateCheckResultSchema,
  update_installed: updateInstalledSchema,
  error_captured: errorCapturedSchema,
  diagnostics_uploaded: diagnosticsUploadedSchema
} as const

export function durationBucket(ms: number): DurationBucket {
  const minutes = ms / 60_000
  if (minutes < 1) {
    return '<1m'
  }
  if (minutes < 10) {
    return '1-10m'
  }
  if (minutes < 60) {
    return '10-60m'
  }
  return minutes < 240 ? '1-4h' : '4h+'
}

export function countBucket(count: number): CountBucket {
  if (count <= 0) {
    return '0'
  }
  if (count === 1) {
    return '1'
  }
  if (count <= 5) {
    return '2-5'
  }
  return count <= 20 ? '6-20' : '21+'
}

export function sizeBucket(bytes: number): SizeBucket {
  if (bytes < 100 * 1024) {
    return '<100KB'
  }
  if (bytes < 1024 * 1024) {
    return '100KB-1MB'
  }
  return bytes <= 4 * 1024 * 1024 ? '1-4MB' : '4MB+'
}
