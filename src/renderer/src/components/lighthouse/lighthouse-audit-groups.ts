// Groups a run's audits by category, then by how they did, for the audit list.
import type { LighthouseAuditSummary } from '../../../../shared/lighthouse-overview-types'
import type { LighthouseCategory } from '../../../../shared/lighthouse-types'
import { LIGHTHOUSE_CATEGORIES } from '../../../../shared/lighthouse-types'

export type LighthouseAuditGroupId = 'failed' | 'warnings' | 'passed' | 'other'

export type LighthouseAuditGroup = { id: LighthouseAuditGroupId; audits: LighthouseAuditSummary[] }

export type LighthouseCategoryAudits = {
  category: LighthouseCategory
  groups: LighthouseAuditGroup[]
}

export function lighthouseAuditGroupId(audit: LighthouseAuditSummary): LighthouseAuditGroupId {
  switch (audit.status) {
    case 'failed':
    case 'error':
      return 'failed'
    case 'warning':
    case 'informative':
      return 'warnings'
    case 'passed':
      return 'passed'
    case 'manual':
    case 'not-applicable':
      return 'other'
  }
}

const GROUP_ORDER: LighthouseAuditGroupId[] = ['failed', 'warnings', 'passed', 'other']

// Heaviest and costliest first, so the fixes that move the score lead each group.
function compareAudits(a: LighthouseAuditSummary, b: LighthouseAuditSummary): number {
  return (
    b.weight - a.weight ||
    (b.savingsMs ?? 0) - (a.savingsMs ?? 0) ||
    (b.savingsBytes ?? 0) - (a.savingsBytes ?? 0) ||
    (a.score ?? 1) - (b.score ?? 1) ||
    a.title.localeCompare(b.title)
  )
}

export function groupLighthouseAudits(
  audits: readonly LighthouseAuditSummary[],
  categories: readonly LighthouseCategory[]
): LighthouseCategoryAudits[] {
  return LIGHTHOUSE_CATEGORIES.filter((category) => categories.includes(category)).flatMap(
    (category) => {
      const inCategory = audits.filter((audit) => audit.categoryIds.includes(category))
      if (inCategory.length === 0) {
        return []
      }
      const groups = GROUP_ORDER.map((id) => ({
        id,
        audits: inCategory
          .filter((audit) => lighthouseAuditGroupId(audit) === id)
          .sort(compareAudits)
      })).filter((group) => group.audits.length > 0)
      return [{ category, groups }]
    }
  )
}
