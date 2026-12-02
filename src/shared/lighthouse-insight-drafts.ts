// Shared pieces for building Lighthouse insights.
import type { LighthouseInsight } from './lighthouse-overview-types'
import {
  lighthouseAuditSavingsBytes,
  lighthouseAuditSavingsMs,
  lighthouseAuditStatus
} from './lighthouse-report-audits'
import {
  lhrNode,
  type LhrAudit,
  type LhrItem,
  type LighthouseReportJson
} from './lighthouse-report-json'

/** An insight before ranking; severity falls back to one worked out from its savings. */
export type InsightDraft = Omit<LighthouseInsight, 'severity'> & {
  severity?: LighthouseInsight['severity']
}

export function issueAudits(report: LighthouseReportJson, ids: readonly string[]): LhrAudit[] {
  return ids.flatMap((id) => {
    const audit = report.audits[id]
    const status = audit ? lighthouseAuditStatus(audit) : null
    return audit && (status === 'failed' || status === 'warning') ? [audit] : []
  })
}

function maxOf(values: (number | undefined)[]): number | undefined {
  const present = values.filter((value): value is number => value !== undefined && value > 0)
  return present.length > 0 ? Math.max(...present) : undefined
}

export function savingsOf(
  audits: LhrAudit[]
): Pick<LighthouseInsight, 'savingsMs' | 'savingsBytes'> {
  const savingsMs = maxOf(audits.map(lighthouseAuditSavingsMs))
  const savingsBytes = maxOf(audits.map(lighthouseAuditSavingsBytes))
  return {
    ...(savingsMs !== undefined ? { savingsMs } : {}),
    ...(savingsBytes !== undefined ? { savingsBytes } : {})
  }
}

export function quote(text: string, max = 60): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  return `“${clean.length > max ? `${clean.slice(0, max - 1)}…` : clean}”`
}

export function nodeName(item: LhrItem | null | undefined): string | null {
  const node = lhrNode(item?.node) ?? lhrNode(item)
  if (node?.nodeLabel) {
    return quote(node.nodeLabel)
  }
  return node?.selector ? `\`${node.selector.split(' > ').pop()}\`` : null
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`
}
