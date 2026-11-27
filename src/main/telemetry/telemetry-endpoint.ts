// Where usage events and delete requests go. MUSTER_TELEMETRY_URL points a dev build at a local server.

import { musterToolsKeyHeaders, resolveMusterToolsKey } from '../muster-tools-key'

const DEFAULT_TELEMETRY_BASE_URL = 'https://muster.tools.efront.dev'

export const resolveTelemetryKey = resolveMusterToolsKey
export const telemetryKeyHeaders = musterToolsKeyHeaders

function telemetryBaseUrl(): string {
  const configured = process.env.MUSTER_TELEMETRY_URL?.trim()
  return (configured ? configured : DEFAULT_TELEMETRY_BASE_URL).replace(/\/+$/, '')
}

export function resolveTelemetryIngestUrl(): string {
  return `${telemetryBaseUrl()}/telemetry/ingest`
}

export function resolveTelemetryDeleteUrl(): string {
  return `${telemetryBaseUrl()}/telemetry/delete`
}
