// The parts of a Lighthouse JSON result (LHR) Muster reads, covering Lighthouse 10 to 13.

export type LhrNode = {
  type: 'node'
  selector?: string
  snippet?: string
  nodeLabel?: string
}

export type LhrHeading = {
  key: string | null
  valueType?: string
  label?: unknown
  granularity?: number
  subItemsHeading?: { key: string; valueType?: string }
}

export type LhrItem = Record<string, unknown> & {
  subItems?: { type: 'subitems'; items: Record<string, unknown>[] }
}

export type LhrDetails = {
  type: string
  headings?: LhrHeading[]
  items?: unknown
  overallSavingsMs?: number
  overallSavingsBytes?: number
  debugData?: Record<string, unknown>
}

export type LhrAudit = {
  id: string
  title: string
  description?: string
  score: number | null
  scoreDisplayMode: string
  numericValue?: number
  numericUnit?: string
  displayValue?: string
  metricSavings?: Record<string, number | undefined>
  details?: LhrDetails
  errorMessage?: string
  warnings?: string[]
}

export type LhrAuditRef = { id: string; weight: number; group?: string; acronym?: string }

export type LhrCategory = {
  id: string
  title: string
  score: number | null
  auditRefs: LhrAuditRef[]
}

export type LhrEntity = { name: string; isFirstParty?: boolean }

export type LighthouseReportJson = {
  lighthouseVersion: string
  requestedUrl?: string
  mainDocumentUrl?: string
  finalDisplayedUrl?: string
  finalUrl?: string
  runWarnings?: string[]
  runtimeError?: { code: string; message: string }
  audits: Record<string, LhrAudit>
  categories: Record<string, LhrCategory>
  entities?: LhrEntity[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Null when the text is not a Lighthouse result. */
export function parseLighthouseReport(json: string): LighthouseReportJson | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(json)
  } catch {
    return null
  }
  if (!isRecord(parsed) || !isRecord(parsed.audits) || !isRecord(parsed.categories)) {
    return null
  }
  return parsed as LighthouseReportJson
}

export function lhrRecords(value: unknown): LhrItem[] {
  return Array.isArray(value) ? value.filter(isRecord) : []
}

export function lhrNode(value: unknown): LhrNode | null {
  return isRecord(value) && value.type === 'node' ? (value as LhrNode) : null
}

/** Items of a table, or of the tables nested in a list (Lighthouse 12+ insight audits). */
export function lhrTableItems(details: LhrDetails | undefined): LhrItem[] {
  if (!details) {
    return []
  }
  if (details.type === 'list') {
    return lhrRecords(details.items).flatMap((entry) =>
      entry.type === 'table' || entry.type === 'opportunity' ? lhrRecords(entry.items) : []
    )
  }
  return lhrRecords(details.items)
}

/** The first DOM node a list-type details block names, e.g. the LCP element. */
export function lhrFirstNode(details: LhrDetails | undefined): LhrNode | null {
  for (const entry of lhrRecords(details?.items)) {
    const node = lhrNode(entry) ?? lhrNode(entry.node)
    if (node) {
      return node
    }
    for (const item of entry.type === 'table' ? lhrRecords(entry.items) : []) {
      const nested = lhrNode(item.node)
      if (nested) {
        return nested
      }
    }
  }
  return null
}

export function lhrNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}
