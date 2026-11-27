// Crash reports go to a public GitHub repo, so their logs never ride along in
// the issue. The bundle uploads through the diagnostics endpoint instead and
// the report carries only the support code that the upload returns.

import os from 'node:os'
import { app } from 'electron'
import {
  sanitizeCrashReportString,
  type CrashReportDiagnosticBundle
} from '../../shared/crash-reporting'
import {
  collectDiagnosticBundle,
  getDiagnosticsStatus,
  uploadDiagnosticBundle
} from '../observability'
import {
  resolveDiagnosticOrcaChannel,
  resolveDiagnosticTokenEndpoint
} from '../observability/diagnostic-upload-endpoint'
import { trackDiagnosticsUploaded } from '../telemetry/diagnostics-telemetry'

const CRASH_REPORT_LOG_LOOKBACK_MINUTES = 3 * 24 * 60

function formatUnknownError(error: unknown): string {
  return sanitizeCrashReportString(error instanceof Error ? error.message : String(error))
}

async function uploadCrashDiagnosticBundle(): Promise<CrashReportDiagnosticBundle> {
  const status = getDiagnosticsStatus()
  if (!status.bundleEnabled) {
    return {
      status: 'not_uploaded',
      reason: status.disabledReason ?? 'diagnostic bundle collection is disabled'
    }
  }

  let bundle: ReturnType<typeof collectDiagnosticBundle>
  try {
    bundle = collectDiagnosticBundle({
      appVersion: app.getVersion(),
      platform: os.platform(),
      arch: os.arch(),
      osRelease: os.release(),
      orcaChannel: resolveDiagnosticOrcaChannel(),
      // Why: Help > Report Crash is often used after relaunch, long after the
      // default 30 minute support bundle window would miss the failure context.
      lookbackMinutes: CRASH_REPORT_LOG_LOOKBACK_MINUTES
    })
  } catch (error) {
    return { status: 'not_uploaded', reason: formatUnknownError(error) }
  }

  const tokenEndpoint = resolveDiagnosticTokenEndpoint()
  if (!tokenEndpoint) {
    return { status: 'not_uploaded', reason: 'diagnostic upload is not configured for this build' }
  }
  try {
    const { ticketId } = await uploadDiagnosticBundle({
      tokenEndpoint,
      payload: bundle.payload,
      bundleSubmissionId: bundle.bundleSubmissionId
    })
    trackDiagnosticsUploaded('crash_dialog', bundle.bytes)
    return {
      status: 'uploaded',
      ticketId,
      bundleSubmissionId: bundle.bundleSubmissionId,
      bytes: bundle.bytes,
      spanCount: bundle.spanCount
    }
  } catch (error) {
    return {
      status: 'not_uploaded',
      reason: `diagnostic log upload failed: ${formatUnknownError(error)}`,
      bytes: bundle.bytes,
      spanCount: bundle.spanCount
    }
  }
}

export async function prepareCrashDiagnosticBundle(
  includeDiagnosticLogs: boolean
): Promise<CrashReportDiagnosticBundle> {
  return includeDiagnosticLogs
    ? uploadCrashDiagnosticBundle()
    : { status: 'not_uploaded', reason: 'diagnostic log upload skipped by user' }
}

/** The support code to hand the feedback endpoint, when the logs uploaded. */
export function supportCodeOf(bundle: CrashReportDiagnosticBundle): string | undefined {
  return bundle.status === 'uploaded' ? bundle.ticketId : undefined
}
