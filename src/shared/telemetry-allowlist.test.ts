import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildTelemetryAllowlist } from './telemetry-allowlist'

// Strings longer than this without an enum, const or pattern could carry paths or prose.
const FREE_TEXT_MAX_LENGTH = 64

const EXPORT_PATH = join(__dirname, '..', '..', 'config', 'telemetry-allowlist.json')

type JsonSchema = {
  type?: string | string[]
  enum?: unknown[]
  const?: unknown
  pattern?: string
  maxLength?: number
  properties?: Record<string, JsonSchema>
  items?: JsonSchema
  anyOf?: JsonSchema[]
  oneOf?: JsonSchema[]
}

function unboundedStrings(schema: JsonSchema, at: string): string[] {
  const found: string[] = []
  const types = Array.isArray(schema.type) ? schema.type : [schema.type]
  const closed = schema.enum !== undefined || schema.const !== undefined || schema.pattern
  if (types.includes('string') && !closed) {
    if (schema.maxLength === undefined || schema.maxLength > FREE_TEXT_MAX_LENGTH) {
      found.push(at)
    }
  }
  for (const [key, child] of Object.entries(schema.properties ?? {})) {
    found.push(...unboundedStrings(child, `${at}.${key}`))
  }
  if (schema.items) {
    found.push(...unboundedStrings(schema.items, `${at}[]`))
  }
  for (const child of [...(schema.anyOf ?? []), ...(schema.oneOf ?? [])]) {
    found.push(...unboundedStrings(child, at))
  }
  return found
}

describe('telemetry allowlist', () => {
  const allowlist = buildTelemetryAllowlist()

  it('matches the exported copy the ingest server validates against', () => {
    // Regenerate with `pnpm telemetry:export-schema` after changing an event schema.
    if (process.env.MUSTER_EXPORT_TELEMETRY_ALLOWLIST === '1') {
      writeFileSync(EXPORT_PATH, `${JSON.stringify(allowlist, null, 2)}\n`)
    }
    // Parsed, so oxfmt's layout of the committed file doesn't matter.
    expect(JSON.parse(readFileSync(EXPORT_PATH, 'utf8'))).toEqual(
      JSON.parse(JSON.stringify(allowlist))
    )
  })

  it('closes every event to unknown properties', () => {
    for (const [name, schema] of Object.entries(allowlist.events)) {
      expect(schema.additionalProperties, name).toBe(false)
    }
  })

  it('has no unbounded free-text string fields', () => {
    const offenders = Object.entries(allowlist.events).flatMap(([name, schema]) =>
      unboundedStrings(schema as JsonSchema, name)
    )
    expect(offenders).toEqual([])
  })
})
