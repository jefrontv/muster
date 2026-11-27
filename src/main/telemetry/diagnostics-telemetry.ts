import { sizeBucket } from '../../shared/telemetry-events-muster'
import { track } from './client'

export function trackDiagnosticsUploaded(source: 'settings' | 'crash_dialog', bytes: number): void {
  track('diagnostics_uploaded', { source, size_bucket: sizeBucket(bytes) })
}
