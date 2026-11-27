import { persistTelemetryQueueNow, track } from './client'
import { errorFingerprint } from './error-fingerprint'
import {
  ERROR_CAPTURE_REASONS,
  type ERROR_CAPTURE_PROCESSES,
  type ErrorCaptureKind
} from '../../shared/telemetry-events-muster'

type ErrorProcess = (typeof ERROR_CAPTURE_PROCESSES)[number]
type ErrorReason = (typeof ERROR_CAPTURE_REASONS)[number]

// One event per fingerprint per session; a crash loop must not flood the queue.
const MAX_FINGERPRINTS_PER_SESSION = 50
const seen = new Set<string>()

function emit(
  process: ErrorProcess,
  kind: ErrorCaptureKind,
  reason: ErrorReason,
  fingerprint: string
): void {
  if (seen.has(fingerprint) || seen.size >= MAX_FINGERPRINTS_PER_SESSION) {
    return
  }
  seen.add(fingerprint)
  track('error_captured', { process, kind, reason, fingerprint })
}

function readString(value: unknown, key: string): string | undefined {
  if (typeof value !== 'object' || value === null) {
    return undefined
  }
  const field = (value as Record<string, unknown>)[key]
  return typeof field === 'string' ? field : undefined
}

export function captureMainError(
  kind: 'uncaught_exception' | 'unhandled_rejection',
  error: unknown
): void {
  try {
    const fingerprint = errorFingerprint({
      name: readString(error, 'name') ?? typeof error,
      stack: readString(error, 'stack')
    })
    emit('main', kind, 'error', fingerprint)
    if (kind === 'uncaught_exception') {
      // The guard re-throws next tick and the process exits before the debounced write.
      persistTelemetryQueueNow()
    }
  } catch {
    // Telemetry must never turn one fault into two.
  }
}

export function captureRendererError(
  kind: 'react_boundary' | 'renderer_error',
  error: { name?: string; stack?: string; boundaryId?: string }
): void {
  try {
    const extra = error.boundaryId ? [error.boundaryId] : []
    emit(
      'renderer',
      kind,
      'error',
      errorFingerprint({ name: error.name, stack: error.stack, extra })
    )
  } catch {
    // Telemetry must never turn one fault into two.
  }
}

function processOf(source: 'renderer' | 'child', processType: string): ErrorProcess {
  if (source === 'renderer') {
    return 'renderer'
  }
  const type = processType.toLowerCase()
  return type === 'gpu' ? 'gpu' : type === 'utility' ? 'utility' : 'other'
}

function reasonOf(reason: string): ErrorReason {
  const normalized = reason.replaceAll('-', '_')
  return (ERROR_CAPTURE_REASONS as readonly string[]).includes(normalized)
    ? (normalized as ErrorReason)
    : 'other'
}

export function captureProcessGone(
  source: 'renderer' | 'child',
  processType: string,
  reason: string,
  exitCode: number | null
): void {
  try {
    const process = processOf(source, processType)
    const fingerprint = errorFingerprint({
      name: `${source}:${processType}`,
      extra: [reason, String(exitCode)]
    })
    emit(
      process,
      source === 'renderer' ? 'render_process_gone' : 'child_process_gone',
      reasonOf(reason),
      fingerprint
    )
  } catch {
    // Telemetry must never turn one fault into two.
  }
}

export function _resetErrorCaptureForTests(): void {
  seen.clear()
}
