// Audit summaries and details for the renderer, worked out from the stored Lighthouse JSON.
import type {
  LighthouseAuditColumn,
  LighthouseAuditDetail,
  LighthouseAuditItem,
  LighthouseAuditStatus,
  LighthouseAuditSummary
} from './lighthouse-overview-types'
import {
  LIGHTHOUSE_CATEGORIES,
  type LighthouseCategory,
  type LighthouseMetricId
} from './lighthouse-types'
import {
  lhrNode,
  lhrNumber,
  lhrRecords,
  lhrTableItems,
  type LhrAudit,
  type LhrDetails,
  type LhrHeading,
  type LhrItem,
  type LighthouseReportJson
} from './lighthouse-report-json'
import { lighthouseCellText } from './lighthouse-report-values'

export const LIGHTHOUSE_AUDIT_ITEM_CAP = 50
const SUB_ITEM_CAP = 5
const PASS_THRESHOLD = 0.9

const METRIC_IDS_BY_ACRONYM: Record<string, LighthouseMetricId> = {
  LCP: 'lcp',
  CLS: 'cls',
  TBT: 'tbt',
  INP: 'inp',
  FCP: 'fcp',
  SI: 'si'
}

export const LIGHTHOUSE_METRIC_AUDIT_IDS: Record<LighthouseMetricId, string> = {
  lcp: 'largest-contentful-paint',
  cls: 'cumulative-layout-shift',
  tbt: 'total-blocking-time',
  inp: 'interaction-to-next-paint',
  fcp: 'first-contentful-paint',
  si: 'speed-index'
}

export function lighthouseAuditStatus(audit: LhrAudit): LighthouseAuditStatus {
  switch (audit.scoreDisplayMode) {
    case 'error':
      return 'error'
    case 'notApplicable':
      return 'not-applicable'
    case 'manual':
      return 'manual'
    case 'informative':
      return 'informative'
  }
  if (audit.score === null) {
    return 'informative'
  }
  if (audit.score >= PASS_THRESHOLD) {
    return 'passed'
  }
  return audit.score >= 0.5 ? 'warning' : 'failed'
}

function isIssue(audit: LhrAudit): boolean {
  const status = lighthouseAuditStatus(audit)
  return status === 'failed' || status === 'warning'
}

/** Time the fix would save: the largest metric saving, else Lighthouse's overall estimate. */
export function lighthouseAuditSavingsMs(audit: LhrAudit): number | undefined {
  if (!isIssue(audit)) {
    return undefined
  }
  const savings = Object.entries(audit.metricSavings ?? {})
    .filter(([metric]) => metric !== 'CLS')
    .map(([, value]) => lhrNumber(value) ?? 0)
  const best = Math.max(0, ...savings, lhrNumber(audit.details?.overallSavingsMs) ?? 0)
  return best > 0 ? Math.round(best) : undefined
}

export function lighthouseAuditSavingsBytes(audit: LhrAudit): number | undefined {
  if (!isIssue(audit)) {
    return undefined
  }
  const details = audit.details
  const direct =
    lhrNumber(details?.overallSavingsBytes) ?? lhrNumber(details?.debugData?.wastedBytes)
  const summed = lhrTableItems(details).reduce(
    (sum, item) => sum + (lhrNumber(item.wastedBytes) ?? 0),
    0
  )
  const bytes = direct ?? summed
  return bytes > 0 ? Math.round(bytes) : undefined
}

function metricIdsFor(audit: LhrAudit): LighthouseMetricId[] | undefined {
  const ids = new Set<LighthouseMetricId>()
  for (const [metric, auditId] of Object.entries(LIGHTHOUSE_METRIC_AUDIT_IDS)) {
    if (auditId === audit.id) {
      ids.add(metric as LighthouseMetricId)
    }
  }
  for (const acronym of Object.keys(audit.metricSavings ?? {})) {
    const id = METRIC_IDS_BY_ACRONYM[acronym]
    if (id) {
      ids.add(id)
    }
  }
  return ids.size > 0 ? [...ids] : undefined
}

type AuditPlacement = { categoryIds: LighthouseCategory[]; groupId?: string; weight: number }

/** Where each audit sits in the categories Muster shows; hidden audits are left out. */
function auditPlacements(report: LighthouseReportJson): Map<string, AuditPlacement> {
  const placements = new Map<string, AuditPlacement>()
  for (const categoryId of LIGHTHOUSE_CATEGORIES) {
    for (const ref of report.categories[categoryId]?.auditRefs ?? []) {
      if (ref.group === 'hidden') {
        continue
      }
      const existing = placements.get(ref.id)
      if (existing) {
        existing.categoryIds.push(categoryId)
        existing.weight = Math.max(existing.weight, ref.weight)
      } else {
        placements.set(ref.id, {
          categoryIds: [categoryId],
          groupId: ref.group,
          weight: ref.weight
        })
      }
    }
  }
  return placements
}

function summarize(audit: LhrAudit, placement: AuditPlacement): LighthouseAuditSummary {
  const summary: LighthouseAuditSummary = {
    id: audit.id,
    title: audit.title,
    description: audit.description ?? '',
    score: audit.score,
    status: lighthouseAuditStatus(audit),
    categoryIds: [...placement.categoryIds],
    weight: placement.weight
  }
  const savingsMs = lighthouseAuditSavingsMs(audit)
  const savingsBytes = lighthouseAuditSavingsBytes(audit)
  const metricIds = metricIdsFor(audit)
  return {
    ...summary,
    ...(audit.displayValue ? { displayValue: audit.displayValue } : {}),
    ...(placement.groupId ? { groupId: placement.groupId } : {}),
    ...(savingsMs !== undefined ? { savingsMs } : {}),
    ...(savingsBytes !== undefined ? { savingsBytes } : {}),
    ...(metricIds ? { metricIds } : {})
  }
}

export function lighthouseAuditSummaries(report: LighthouseReportJson): LighthouseAuditSummary[] {
  const summaries: LighthouseAuditSummary[] = []
  for (const [id, placement] of auditPlacements(report)) {
    const audit = report.audits[id]
    if (audit) {
      summaries.push(summarize(audit, placement))
    }
  }
  return summaries
}

function columnsOf(headings: LhrHeading[]): LighthouseAuditColumn[] {
  return headings.flatMap((heading) =>
    heading.key
      ? [
          {
            key: heading.key,
            label: typeof heading.label === 'string' ? heading.label : '',
            valueType: heading.valueType ?? 'text'
          }
        ]
      : []
  )
}

function itemMeta(item: Record<string, unknown>): Omit<LighthouseAuditItem, 'cells'> {
  const node = lhrNode(item.node)
  return {
    ...(typeof item.url === 'string' ? { url: item.url } : {}),
    ...(node?.selector ? { selector: node.selector } : {}),
    ...(node?.snippet ? { snippet: node.snippet } : {}),
    ...(node?.nodeLabel ? { nodeLabel: node.nodeLabel } : {})
  }
}

function rowsFor(item: LhrItem, headings: LhrHeading[]): LighthouseAuditItem[] {
  const cells: LighthouseAuditItem['cells'] = {}
  for (const heading of headings) {
    if (heading.key) {
      cells[heading.key] = lighthouseCellText(
        item[heading.key],
        heading.valueType,
        heading.granularity
      )
    }
  }
  const rows: LighthouseAuditItem[] = [{ cells, ...itemMeta(item) }]
  for (const sub of lhrRecords(item.subItems?.items).slice(0, SUB_ITEM_CAP)) {
    const subCells: LighthouseAuditItem['cells'] = {}
    for (const heading of headings) {
      const subHeading = heading.subItemsHeading
      if (heading.key && subHeading) {
        subCells[heading.key] = lighthouseCellText(
          sub[subHeading.key],
          subHeading.valueType ?? heading.valueType,
          heading.granularity
        )
      }
    }
    rows.push({ cells: subCells, ...itemMeta(sub), subItem: true })
  }
  return rows
}

type Table = { headings: LhrHeading[]; items: LhrItem[] }

const CHECKLIST_HEADINGS: LhrHeading[] = [
  { key: 'label', valueType: 'text', label: 'Check' },
  { key: 'result', valueType: 'text', label: 'Result' }
]

function checklistTable(entry: Record<string, unknown>): Table {
  const checks = entry.items && typeof entry.items === 'object' ? Object.values(entry.items) : []
  return {
    headings: CHECKLIST_HEADINGS,
    items: lhrRecords(checks).map((check) => ({
      label: check.label,
      result: check.value === true ? 'Pass' : 'Fail'
    }))
  }
}

/** Tables in the details block; list-type blocks (Lighthouse 12+ insights) hold several. */
function tablesOf(details: LhrDetails | undefined): Table[] {
  if (!details) {
    return []
  }
  if (details.type === 'list') {
    return lhrRecords(details.items).flatMap((entry) => tablesOf(entry as LhrDetails))
  }
  if (details.type === 'checklist') {
    return [checklistTable(details as Record<string, unknown>)]
  }
  if (details.type === 'node') {
    const node = details as Record<string, unknown>
    return [{ headings: [{ key: 'node', valueType: 'node', label: '' }], items: [{ node }] }]
  }
  if (details.type === 'table' || details.type === 'opportunity') {
    return [{ headings: details.headings ?? [], items: lhrRecords(details.items) }]
  }
  return []
}

export function lighthouseAuditDetail(
  report: LighthouseReportJson,
  auditId: string
): LighthouseAuditDetail | null {
  const audit = report.audits[auditId]
  if (!audit) {
    return null
  }
  const placement = auditPlacements(report).get(auditId) ?? { categoryIds: [], weight: 0 }
  const columns: LighthouseAuditColumn[] = []
  const items: LighthouseAuditItem[] = []
  let shown = 0
  let total = 0
  for (const table of tablesOf(audit.details)) {
    for (const column of columnsOf(table.headings)) {
      if (!columns.some((existing) => existing.key === column.key)) {
        columns.push(column)
      }
    }
    for (const item of table.items) {
      total++
      if (shown < LIGHTHOUSE_AUDIT_ITEM_CAP) {
        shown++
        items.push(...rowsFor(item, table.headings))
      }
    }
  }
  return {
    ...summarize(audit, placement),
    columns,
    items,
    omittedItems: total - shown,
    ...(audit.errorMessage ? { errorMessage: audit.errorMessage } : {}),
    ...(audit.warnings?.length ? { warnings: audit.warnings } : {})
  }
}
