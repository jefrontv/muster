// Local ring of the most recent events that reached the server, for the
// Privacy pane's "View what's sent" and export. Never leaves the machine.

import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import type { SentEventRecord } from '../../shared/telemetry-privacy-types'
import type { TelemetryEnvelope } from './telemetry-envelope'

const MAX_RECORDS = 200

export class SentEventsLog {
  private records: SentEventRecord[] = []

  constructor(private readonly filePath: string | null) {}

  load(): void {
    if (!this.filePath) {
      return
    }
    try {
      const parsed: unknown = JSON.parse(readFileSync(this.filePath, 'utf8'))
      if (Array.isArray(parsed)) {
        this.records = (parsed as SentEventRecord[]).slice(-MAX_RECORDS)
      }
    } catch {
      this.records = []
    }
  }

  recordBatch(envelope: TelemetryEnvelope): void {
    for (const event of envelope.events) {
      this.records.push({
        sent_at: envelope.sent_at,
        install_id: envelope.install_id,
        common: envelope.common,
        name: event.name,
        ts: event.ts,
        props: event.props
      })
    }
    this.records = this.records.slice(-MAX_RECORDS)
    this.persist()
  }

  list(): SentEventRecord[] {
    return [...this.records]
  }

  clear(): void {
    this.records = []
    this.persist()
  }

  private persist(): void {
    if (!this.filePath) {
      return
    }
    try {
      mkdirSync(dirname(this.filePath), { recursive: true })
      const tmp = `${this.filePath}.tmp`
      writeFileSync(tmp, JSON.stringify(this.records), { encoding: 'utf8', mode: 0o600 })
      renameSync(tmp, this.filePath)
    } catch (error) {
      console.warn('[telemetry] could not persist the sent-events log:', error)
    }
  }
}
