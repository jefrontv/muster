// Lighthouse runs, notes and summaries stored per project in Muster's app data.

export type LighthouseDevice = 'mobile' | 'desktop'

export type LighthouseCategory = 'performance' | 'accessibility' | 'best-practices' | 'seo'

export const LIGHTHOUSE_CATEGORIES: readonly LighthouseCategory[] = [
  'performance',
  'accessibility',
  'best-practices',
  'seo'
]

export type LighthouseRunOptions = {
  url: string
  device: LighthouseDevice
  categories: LighthouseCategory[]
  /** Short title for the tab and history, e.g. "Homepage (mobile)". */
  name?: string
}

export type LighthouseRunStatus = 'running' | 'done' | 'failed'

/** Scores are 0 to 1, as Lighthouse reports them; null when the category was not run. */
export type LighthouseScores = Partial<Record<LighthouseCategory, number | null>>

export type LighthouseMetricId = 'lcp' | 'cls' | 'tbt' | 'inp' | 'fcp' | 'si'

export type LighthouseMetric = {
  /** Milliseconds, except CLS which is unitless. */
  value: number
  score: number | null
}

export type LighthouseMetrics = {
  lcp: LighthouseMetric
  cls: LighthouseMetric
  tbt: LighthouseMetric
  /** Lab runs rarely measure INP, so it is often missing. */
  inp?: LighthouseMetric
  fcp: LighthouseMetric
  si: LighthouseMetric
}

export type LighthouseRunRecord = {
  id: string
  projectId: string
  url: string
  name?: string
  device: LighthouseDevice
  categories: LighthouseCategory[]
  status: LighthouseRunStatus
  error?: string
  startedAt: number
  finishedAt?: number
  /** 'electron' marks the hidden-window fallback, whose scores are less reliable. */
  browser: 'chrome' | 'electron'
  scores: LighthouseScores
  /** Null until the run finishes. */
  metrics: LighthouseMetrics | null
  /** File name of the full JSON report in the project's tool-data files folder. */
  reportFile: string | null
}

export type LighthouseNoteTarget =
  | { kind: 'run' }
  | { kind: 'audit'; auditId: string }
  | { kind: 'metric'; metricId: LighthouseMetricId }

export type LighthouseAuthor = { kind: 'user' } | { kind: 'agent'; name: string }

export type LighthouseNote = {
  id: string
  runId: string
  target: LighthouseNoteTarget
  markdown: string
  author: LighthouseAuthor
  createdAt: number
}

/** One per run; its id is the run id. */
export type LighthouseSummary = {
  id: string
  runId: string
  markdown: string
  author: LighthouseAuthor
  updatedAt: number
}
