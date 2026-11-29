// Site runs also execute inside the --site-mcp process, which has no telemetry client and must not
// import Electron-bound code. So the events go through an injected sink: the GUI sets it to track(),
// the MCP process to an append-only spool the GUI drains (telemetry-spool.ts).

import type { EventProps } from '../../shared/telemetry-events'
import { classifyFailure, countBucket, durationBucket } from '../../shared/telemetry-measures'
import type { SiteRunGroup } from '../../shared/site-types'
import type { SiteRunStatus } from '../../shared/site-run-types'

export type SiteTelemetryEventName = 'site_run_finished' | 'site_ssh_connect_failed'
export type SiteTelemetrySink = <N extends SiteTelemetryEventName>(
  name: N,
  props: EventProps<N>
) => void

let sink: SiteTelemetrySink | null = null

export function setSiteTelemetrySink(next: SiteTelemetrySink | null): void {
  sink = next
}

function emit<N extends SiteTelemetryEventName>(name: N, props: EventProps<N>): void {
  try {
    sink?.(name, props)
  } catch {
    // Telemetry must never fail a run.
  }
}

export type SiteRunTrigger = 'ui' | 'mcp'
export type SiteRunHost = 'local' | 'ssh'

/** Environments are SSH targets; only a loopback hostname runs against this machine. */
export function siteRunHostOf(hostname: string | null | undefined): SiteRunHost {
  const host = hostname?.trim().toLowerCase() ?? ''
  return host === 'localhost' || host === '::1' || host.startsWith('127.') ? 'local' : 'ssh'
}

export type SiteRunTelemetry = {
  kind: SiteRunGroup
  trigger: SiteRunTrigger
  host: SiteRunHost
}

export function trackSiteRunFinished(
  run: SiteRunTelemetry,
  outcome: {
    /** 'blocked' and 'refused' both mean the run never got to work. */
    status: SiteRunStatus | 'refused'
    error?: unknown
    stepCount: number
    durationMs: number
  }
): void {
  const result =
    outcome.status === 'succeeded'
      ? 'ok'
      : outcome.status === 'cancelled'
        ? 'cancelled'
        : outcome.status === 'refused' || outcome.status === 'blocked'
          ? 'refused'
          : 'failed'
  emit('site_run_finished', {
    ...run,
    result,
    ...(result === 'failed' ? { failure_class: classifyFailure(outcome.error) } : {}),
    step_count: countBucket(outcome.stepCount),
    duration: durationBucket(outcome.durationMs)
  })
}

type SshStage = EventProps<'site_ssh_connect_failed'>['stage']

function sshStageOf(error: unknown): SshStage {
  const code =
    typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : ''
  const message = (error instanceof Error ? error.message : String(error)).toLowerCase()
  if (
    code === 'ENOTFOUND' ||
    code === 'EAI_AGAIN' ||
    /getaddrinfo|could not resolve/.test(message)
  ) {
    return 'dns'
  }
  if (/host key|hostkey|fingerprint/.test(message)) {
    return 'host_key'
  }
  if (/authenticat|publickey|password/.test(message)) {
    return 'auth'
  }
  if (
    ['ECONNREFUSED', 'ETIMEDOUT', 'EHOSTUNREACH', 'ENETUNREACH', 'ECONNRESET'].includes(code) ||
    /connect|timed? ?out|handshake/.test(message)
  ) {
    return 'connect'
  }
  return 'other'
}

export function trackSiteSshConnectFailed(error: unknown): void {
  const failureClass = classifyFailure(error)
  if (failureClass === 'cancelled') {
    return
  }
  emit('site_ssh_connect_failed', { failure_class: failureClass, stage: sshStageOf(error) })
}
