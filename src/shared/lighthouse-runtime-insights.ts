// Performance insights about code and delivery: unused or old JavaScript and CSS, main-thread work, the server and layout shifts.
import { issueAudits, nodeName, savingsOf, type InsightDraft } from './lighthouse-insight-drafts'
import { lighthouseAuditSavingsBytes } from './lighthouse-report-audits'
import {
  lhrNumber,
  lhrRecords,
  lhrTableItems,
  type LhrAudit,
  type LighthouseReportJson
} from './lighthouse-report-json'
import {
  formatLighthouseBytes,
  formatLighthouseMs,
  lighthouseItemShortUrl
} from './lighthouse-report-values'

type CodeAuditCopy = { ids: string[]; title: (bytes: string) => string; advice: string }

// Lighthouse 12+ renamed some of these to *-insight; both ids are listed.
const CODE_AUDITS: CodeAuditCopy[] = [
  {
    ids: ['unused-javascript'],
    title: (bytes) => `${bytes} of JavaScript is never used`,
    advice: 'Split bundles or load scripts only on pages that need them.'
  },
  {
    ids: ['unused-css-rules'],
    title: (bytes) => `${bytes} of CSS is never used`,
    advice: 'Remove dead rules or split CSS per page.'
  },
  {
    ids: ['legacy-javascript-insight', 'legacy-javascript'],
    title: (bytes) => `${bytes} of polyfills for old browsers`,
    advice: 'Modern browsers do not need these; target a newer browser baseline.'
  },
  {
    ids: ['duplicated-javascript-insight', 'duplicated-javascript'],
    title: (bytes) => `${bytes} of JavaScript is shipped twice`,
    advice: 'The same modules appear in more than one bundle; dedupe them.'
  },
  {
    ids: ['unminified-javascript'],
    title: (bytes) => `JavaScript could be ${bytes} smaller minified`,
    advice: 'Minify scripts in the build.'
  },
  {
    ids: ['unminified-css'],
    title: (bytes) => `CSS could be ${bytes} smaller minified`,
    advice: 'Minify stylesheets in the build.'
  }
]

function biggestFile(audit: LhrAudit): string {
  const items = lhrTableItems(audit.details)
    .filter((item) => lighthouseItemShortUrl(item))
    .sort((a, b) => (lhrNumber(b.wastedBytes) ?? 0) - (lhrNumber(a.wastedBytes) ?? 0))
  const top = items[0]
  if (!top) {
    return ''
  }
  const wasted = lhrNumber(top.wastedBytes)
  const size = wasted ? ` (${formatLighthouseBytes(wasted)})` : ''
  return ` Biggest: ${lighthouseItemShortUrl(top)}${size}.`
}

function codeInsights(report: LighthouseReportJson): InsightDraft[] {
  return CODE_AUDITS.flatMap((copy) => {
    const audit = issueAudits(report, copy.ids)[0]
    const bytes = audit ? lighthouseAuditSavingsBytes(audit) : undefined
    if (!audit || !bytes) {
      return []
    }
    return [
      {
        id: copy.ids[0],
        kind: 'javascript' as const,
        title: copy.title(formatLighthouseBytes(bytes)),
        detail: `${copy.advice}${biggestFile(audit)}`,
        auditIds: [audit.id],
        ...savingsOf([audit])
      }
    ]
  })
}

function mainThreadInsight(report: LighthouseReportJson): InsightDraft | null {
  const tbt = report.audits['total-blocking-time']
  const audits = issueAudits(report, ['bootup-time', 'mainthread-work-breakdown'])
  if (!tbt || (lhrNumber(tbt.score) ?? 1) >= 0.9 || audits.length === 0) {
    return null
  }
  const bootup = report.audits['bootup-time']
  const script = lhrTableItems(bootup?.details)
    .filter((item) => lighthouseItemShortUrl(item))
    .sort((a, b) => (lhrNumber(b.total) ?? 0) - (lhrNumber(a.total) ?? 0))[0]
  const work = lhrNumber(report.audits['mainthread-work-breakdown']?.numericValue)
  const sentences = [
    `Long tasks block input for ${formatLighthouseMs(lhrNumber(tbt.numericValue) ?? 0)}.`
  ]
  if (work) {
    sentences.push(`The main thread is busy for ${formatLighthouseMs(work)} in total.`)
  }
  if (script) {
    sentences.push(
      `Heaviest script: ${lighthouseItemShortUrl(script)} (${formatLighthouseMs(lhrNumber(script.total) ?? 0)}).`
    )
  }
  return {
    id: 'main-thread',
    kind: 'javascript',
    severity: (lhrNumber(tbt.score) ?? 0) < 0.5 ? 'high' : 'medium',
    title: 'JavaScript keeps the page busy',
    detail: sentences.join(' '),
    auditIds: ['total-blocking-time', ...audits.map((audit) => audit.id)],
    ...savingsOf(audits)
  }
}

function serverInsight(report: LighthouseReportJson): InsightDraft | null {
  const audits = issueAudits(report, [
    'document-latency-insight',
    'server-response-time',
    'redirects',
    'uses-text-compression'
  ])
  if (audits.length === 0) {
    return null
  }
  const failedChecks = audits.flatMap((audit) => {
    const checks =
      audit.details?.type === 'checklist' ? (audit.details as { items?: unknown }).items : null
    return lhrRecords(checks && typeof checks === 'object' ? Object.values(checks) : [])
      .filter((check) => check.value === false && typeof check.label === 'string')
      .map((check) => String(check.label))
  })
  const legacy = audits
    .filter((audit) => audit.details?.type !== 'checklist')
    .map((audit) => (audit.displayValue ? `${audit.title} (${audit.displayValue})` : audit.title))
  const response =
    lhrNumber(report.audits['document-latency-insight']?.details?.debugData?.serverResponseTime) ??
    lhrNumber(report.audits['server-response-time']?.numericValue)
  const slowServer =
    audits.some((audit) => audit.id === 'server-response-time') ||
    failedChecks.some((label) => /server respond/i.test(label))
  return {
    id: 'server',
    kind: 'server',
    title:
      slowServer && response
        ? `The server takes ${formatLighthouseMs(response)} to respond`
        : 'The page HTML could arrive faster',
    detail: `Not passing: ${[...failedChecks, ...legacy].join('; ')}.`,
    auditIds: audits.map((audit) => audit.id),
    ...savingsOf(audits)
  }
}

const SHIFT_AUDIT_IDS = ['cls-culprits-insight', 'layout-shifts', 'layout-shift-elements']

function layoutShiftInsight(report: LighthouseReportJson): InsightDraft | null {
  const cls = report.audits['cumulative-layout-shift']
  const score = lhrNumber(cls?.score)
  if (!cls || score === undefined || score >= 0.9) {
    return null
  }
  const sourceId = SHIFT_AUDIT_IDS.find(
    (id) => lhrTableItems(report.audits[id]?.details).length > 0
  )
  const culprits = sourceId
    ? lhrTableItems(report.audits[sourceId]?.details).filter((item) => nodeName(item))
    : []
  const top = culprits.sort((a, b) => (lhrNumber(b.score) ?? 0) - (lhrNumber(a.score) ?? 0))[0]
  const cause = top
    ? lhrRecords(top.subItems?.items).find((sub) => typeof sub.cause === 'string')
    : null
  const sentences = top ? [`Biggest shift: ${nodeName(top)}.`] : []
  if (cause) {
    sentences.push(`Cause: ${String(cause.cause)}.`)
  }
  sentences.push('Reserve space for images, ads and embeds before they load.')
  return {
    id: 'layout-shift',
    kind: 'layout-shift',
    severity: score < 0.5 ? 'high' : 'medium',
    title: `Content shifts while loading (CLS ${(lhrNumber(cls.numericValue) ?? 0).toFixed(2)})`,
    detail: sentences.join(' '),
    auditIds: ['cumulative-layout-shift', ...(sourceId ? [sourceId] : [])]
  }
}

export function runtimeInsightDrafts(report: LighthouseReportJson): InsightDraft[] {
  const drafts = [
    ...codeInsights(report),
    mainThreadInsight(report),
    serverInsight(report),
    layoutShiftInsight(report)
  ]
  return drafts.filter((draft): draft is InsightDraft => draft !== null)
}
