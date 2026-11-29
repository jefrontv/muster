// Muster-specific usage events, kept apart from the inherited Orca roster in telemetry-events.ts.
// Same rules: closed enums, buckets and booleans only; never paths, names, URLs or free text.

import { z } from 'zod'
import {
  countBucketSchema,
  durationBucketSchema,
  failureClassSchema,
  sessionLengthBucketSchema,
  sizeBucketSchema
} from './telemetry-measures'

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

export const SITE_SETUP_ENTRIES = ['deep_link', 'wizard', 'manual'] as const
export const SITE_SETUP_STEPS = ['clone', 'register', 'serve', 'https', 'import'] as const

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

const appSessionEndedSchema = z.object({ duration_bucket: sessionLengthBucketSchema }).strict()

const viewSwitchedSchema = z.object({ to: topLevelViewSchema, from: topLevelViewSchema }).strict()

const siteReposLinkedSchema = z
  .object({ count_bucket: countBucketSchema, result: setupResultSchema })
  .strict()

const siteSetupStartedSchema = z.object({ entry: z.enum(SITE_SETUP_ENTRIES) }).strict()

const siteSetupFinishedSchema = z
  .object({ result: setupResultSchema, clone_provider: gitProviderSchema })
  .strict()

const siteSetupStepSchema = z
  .object({
    step: z.enum(SITE_SETUP_STEPS),
    result: z.enum(['ok', 'failed', 'skipped']),
    failure_class: failureClassSchema.optional(),
    duration: durationBucketSchema
  })
  .strict()

const siteRunFinishedSchema = z
  .object({
    kind: z.enum(['import', 'deploy']),
    trigger: z.enum(['ui', 'mcp']),
    host: z.enum(['local', 'ssh']),
    result: z.enum(['ok', 'failed', 'cancelled', 'refused']),
    failure_class: failureClassSchema.optional(),
    step_count: countBucketSchema,
    duration: durationBucketSchema
  })
  .strict()

const siteSshConnectFailedSchema = z
  .object({
    failure_class: failureClassSchema,
    stage: z.enum(['dns', 'connect', 'host_key', 'auth', 'other'])
  })
  .strict()

const chatTurnFinishedSchema = z
  .object({
    engine: z.enum(['claude', 'codex', 'omp', 'other']),
    result: z.enum(['completed', 'failed', 'cancelled', 'max_turns']),
    duration: durationBucketSchema,
    tool_calls: countBucketSchema
  })
  .strict()

const appStartupTimedSchema = z
  .object({
    ready_to_show: durationBucketSchema,
    first_interactive: durationBucketSchema,
    // First launch after an install or an update.
    cold: z.boolean()
  })
  .strict()

const windowUnresponsiveSchema = z
  .object({ duration: durationBucketSchema, recovered: z.boolean() })
  .strict()

// A database is made from an existing page, which was already counted as a page.
const pageCreatedSchema = z.object({ kind: z.enum(['page', 'folder', 'diagram']) }).strict()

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
  app_startup_timed: appStartupTimedSchema,
  window_unresponsive: windowUnresponsiveSchema,
  view_switched: viewSwitchedSchema,
  site_repos_linked: siteReposLinkedSchema,
  site_setup_started: siteSetupStartedSchema,
  site_setup_step: siteSetupStepSchema,
  site_setup_finished: siteSetupFinishedSchema,
  site_run_finished: siteRunFinishedSchema,
  site_ssh_connect_failed: siteSshConnectFailedSchema,
  page_created: pageCreatedSchema,
  chat_turn_finished: chatTurnFinishedSchema,
  bots_sidecar_started: botsSidecarStartedSchema,
  bots_sidecar_failed: botsSidecarFailedSchema,
  update_check_result: updateCheckResultSchema,
  update_installed: updateInstalledSchema,
  error_captured: errorCapturedSchema,
  diagnostics_uploaded: diagnosticsUploadedSchema
} as const
