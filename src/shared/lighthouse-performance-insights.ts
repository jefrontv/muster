// Performance insights: the LCP element, render blocking, images and third parties.
import {
  issueAudits,
  plural,
  quote,
  savingsOf,
  type InsightDraft
} from './lighthouse-insight-drafts'
import {
  lhrNumber,
  lhrRecords,
  lhrTableItems,
  type LhrItem,
  type LighthouseReportJson
} from './lighthouse-report-json'
import { lighthouseLcpBreakdown, lighthouseThirdParty } from './lighthouse-report-metrics'
import {
  formatLighthouseBytes,
  formatLighthouseMs,
  lighthouseItemShortUrl,
  lighthouseShortUrl
} from './lighthouse-report-values'

function metricScore(report: LighthouseReportJson, auditId: string): number | null {
  return lhrNumber(report.audits[auditId]?.score) ?? null
}

function lcpInsight(report: LighthouseReportJson): InsightDraft | null {
  const score = metricScore(report, 'largest-contentful-paint')
  const value = lhrNumber(report.audits['largest-contentful-paint']?.numericValue)
  if (score === null || value === undefined || score >= 0.9) {
    return null
  }
  const breakdown = lighthouseLcpBreakdown(report)
  const sentences: string[] = []
  const element = breakdown?.element
  const name = element?.nodeLabel ? quote(element.nodeLabel) : element?.selector
  sentences.push(
    name ? `The largest element is ${name}.` : 'Lighthouse could not name the largest element.'
  )
  const slowest = [...(breakdown?.phases ?? [])].sort((a, b) => b.ms - a.ms)[0]
  if (slowest && slowest.ms > 0) {
    sentences.push(
      `Most of the wait is ${slowest.label.toLowerCase()} (${formatLighthouseMs(slowest.ms)}).`
    )
  }
  const discovery = report.audits['lcp-discovery-insight']
  const checks = lhrRecords(discovery?.details?.items).find((entry) => entry.type === 'checklist')
  const failed = lhrRecords(checks?.items ? Object.values(checks.items) : [])
    .filter((check) => check.value === false && typeof check.label === 'string')
    .map((check) => String(check.label))
  const legacy = issueAudits(report, ['lcp-lazy-loaded', 'prioritize-lcp-image']).map(
    (a) => a.title
  )
  const fixes = [...failed, ...legacy]
  if (fixes.length > 0) {
    sentences.push(`To fix: ${fixes.join('; ')}.`)
  }
  const auditIds = ['largest-contentful-paint']
  for (const id of [
    'lcp-breakdown-insight',
    'largest-contentful-paint-element',
    'lcp-discovery-insight'
  ]) {
    if (report.audits[id]?.details) {
      auditIds.push(id)
    }
  }
  return {
    id: 'lcp',
    kind: 'lcp',
    severity: score < 0.5 ? 'high' : 'medium',
    title: `Largest paint takes ${formatLighthouseMs(value)}`,
    detail: sentences.join(' '),
    auditIds,
    ...savingsOf(issueAudits(report, ['lcp-discovery-insight', 'prioritize-lcp-image']))
  }
}

function topUrls(items: LhrItem[], count = 3): string {
  const urls = items.flatMap((item) => lighthouseItemShortUrl(item) ?? [])
  return urls.length > 0 ? urls.slice(0, count).join(', ') : 'These files'
}

function renderBlockingInsight(report: LighthouseReportJson): InsightDraft | null {
  const audits = issueAudits(report, ['render-blocking-insight', 'render-blocking-resources'])
  const items = lhrTableItems(audits[0]?.details)
  if (audits.length === 0 || items.length === 0) {
    return null
  }
  return {
    id: 'render-blocking',
    kind: 'render-blocking',
    title: `${plural(items.length, 'file')} ${items.length === 1 ? 'blocks' : 'block'} the first paint`,
    detail: `${topUrls(items)} must load before anything shows. Defer, inline or split them.`,
    auditIds: audits.map((audit) => audit.id),
    ...savingsOf(audits)
  }
}

const IMAGE_REASONS: { label: string; test: RegExp; auditId: string }[] = [
  {
    label: 'larger than shown',
    test: /larger than it needs|displayed dimensions/i,
    auditId: 'uses-responsive-images'
  },
  {
    label: 'in an older format',
    test: /modern image format|webp|avif/i,
    auditId: 'modern-image-formats'
  },
  { label: 'poorly compressed', test: /compress/i, auditId: 'uses-optimized-images' },
  { label: 'animated GIF', test: /animated|video/i, auditId: 'efficient-animated-content' }
]

function imageDeliveryInsight(report: LighthouseReportJson): InsightDraft | null {
  const audits = issueAudits(report, [
    'image-delivery-insight',
    ...IMAGE_REASONS.map((r) => r.auditId)
  ])
  const byUrl = new Map<string, Set<string>>()
  for (const audit of audits) {
    for (const item of lhrTableItems(audit.details)) {
      const url = typeof item.url === 'string' ? item.url : null
      if (!url) {
        continue
      }
      const reasons = byUrl.get(url) ?? new Set<string>()
      const texts = lhrRecords(item.subItems?.items).map((sub) => String(sub.reason ?? ''))
      for (const reason of IMAGE_REASONS) {
        if (audit.id === reason.auditId || texts.some((text) => reason.test.test(text))) {
          reasons.add(reason.label)
        }
      }
      byUrl.set(url, reasons)
    }
  }
  if (byUrl.size === 0) {
    return null
  }
  const counts = IMAGE_REASONS.map((reason) => ({
    label: reason.label,
    count: [...byUrl.values()].filter((set) => set.has(reason.label)).length
  })).filter((entry) => entry.count > 0)
  const savings = savingsOf(audits)
  const biggest = [...byUrl.keys()].map(lighthouseShortUrl).find(Boolean)
  const parts = counts.map((entry) => `${entry.count} ${entry.label}`).join(', ')
  return {
    id: 'images-delivery',
    kind: 'images',
    title: savings.savingsBytes
      ? `Images could be ${formatLighthouseBytes(savings.savingsBytes)} smaller`
      : `${plural(byUrl.size, 'image')} could be smaller`,
    detail: `${plural(byUrl.size, 'image')}${parts ? ` (${parts})` : ''}.${biggest ? ` Biggest win: ${biggest}.` : ''}`,
    auditIds: audits.map((audit) => audit.id),
    ...savings
  }
}

function imageListInsight(
  report: LighthouseReportJson,
  auditId: string,
  title: (count: number) => string,
  detail: string
): InsightDraft | null {
  const audits = issueAudits(report, [auditId])
  const items = lhrTableItems(audits[0]?.details)
  if (items.length === 0) {
    return null
  }
  return {
    id: auditId,
    kind: 'images',
    title: title(items.length),
    detail,
    auditIds: [auditId],
    ...savingsOf(audits)
  }
}

function thirdPartyInsight(report: LighthouseReportJson): InsightDraft | null {
  const entries = lighthouseThirdParty(report)
  const mainThreadMs = entries.reduce((sum, entry) => sum + entry.mainThreadMs, 0)
  const facades = issueAudits(report, ['third-party-facades'])
  if (mainThreadMs < 250 && facades.length === 0) {
    return null
  }
  const bytes = entries.reduce((sum, entry) => sum + entry.transferBytes, 0)
  const top = entries
    .slice(0, 3)
    .map((entry) => `${entry.entity} (${formatLighthouseMs(entry.mainThreadMs)})`)
  const auditId = report.audits['third-parties-insight']
    ? 'third-parties-insight'
    : 'third-party-summary'
  return {
    id: 'third-party',
    kind: 'third-party',
    severity: mainThreadMs >= 1000 ? 'high' : mainThreadMs >= 250 ? 'medium' : 'low',
    title: `Third-party code uses ${formatLighthouseMs(mainThreadMs)} of main thread`,
    detail: `Biggest: ${top.join(', ')}. ${formatLighthouseBytes(bytes)} downloaded from ${plural(entries.length, 'third party', 'third parties')}.`,
    auditIds: [auditId, ...facades.map((audit) => audit.id)],
    ...savingsOf(facades)
  }
}

export function loadingInsightDrafts(report: LighthouseReportJson): InsightDraft[] {
  const drafts = [
    lcpInsight(report),
    renderBlockingInsight(report),
    imageDeliveryInsight(report),
    imageListInsight(
      report,
      'unsized-images',
      (count) => `${plural(count, 'image')} ${count === 1 ? 'has' : 'have'} no width and height`,
      'Set width and height (or aspect-ratio) so the page does not jump when they load.'
    ),
    imageListInsight(
      report,
      'offscreen-images',
      (count) => `${plural(count, 'offscreen image')} load up front`,
      'Lazy-load images below the fold so they do not compete with the first view.'
    ),
    thirdPartyInsight(report)
  ]
  return drafts.filter((draft): draft is InsightDraft => draft !== null)
}
