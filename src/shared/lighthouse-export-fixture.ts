// Small hand-written Lighthouse overview for tests of the tab and its exports.
import type { LighthouseOverview } from './lighthouse-overview-types'
import type { LighthouseNote, LighthouseRunRecord, LighthouseSummary } from './lighthouse-types'

export const SAMPLE_PROJECT_ID = 'repo:repo-1'

export const SAMPLE_RUN: LighthouseRunRecord = {
  id: 'run-2',
  projectId: SAMPLE_PROJECT_ID,
  url: 'https://example.com/',
  device: 'mobile',
  categories: ['performance', 'accessibility', 'best-practices', 'seo'],
  status: 'done',
  startedAt: Date.UTC(2026, 11, 2, 9, 0),
  finishedAt: Date.UTC(2026, 11, 2, 9, 1),
  browser: 'chrome',
  scores: { performance: 0.42, accessibility: 0.91, 'best-practices': 0.75, seo: 1 },
  metrics: {
    lcp: { value: 4800, score: 0.2 },
    cls: { value: 0.05, score: 0.98 },
    tbt: { value: 450, score: 0.4 },
    fcp: { value: 1700, score: 0.9 },
    si: { value: 3900, score: 0.7 }
  },
  reportFile: 'run-2.json'
}

export const SAMPLE_OVERVIEW: LighthouseOverview = {
  run: SAMPLE_RUN,
  lighthouseVersion: '12.8.0',
  finalUrl: 'https://example.com/',
  warnings: [],
  insights: [
    {
      id: 'render-blocking',
      kind: 'render-blocking',
      severity: 'high',
      title: 'Eliminate render-blocking resources',
      detail: 'Two stylesheets delay the first paint.',
      auditIds: ['render-blocking-resources'],
      savingsMs: 1200
    },
    {
      id: 'images',
      kind: 'images',
      severity: 'medium',
      title: 'Serve smaller images',
      detail: 'The hero image is **2 MB**.',
      auditIds: ['uses-responsive-images'],
      savingsBytes: 1_500_000
    }
  ],
  lcp: {
    element: { selector: 'img.hero', snippet: '<img class="hero">', nodeLabel: 'Hero' },
    phases: [
      { id: 'ttfb', label: 'Time to first byte', ms: 600 },
      { id: 'load-delay', label: 'Load delay', ms: 1200 },
      { id: 'load-time', label: 'Load time', ms: 2400 },
      { id: 'render-delay', label: 'Render delay', ms: 600 }
    ]
  },
  thirdParty: [
    { entity: 'Google Tag Manager', transferBytes: 120_000, blockingMs: 180, mainThreadMs: 400 }
  ],
  comparison: {
    previousRunId: 'run-1',
    previousFinishedAt: Date.UTC(2026, 11, 1, 9, 0),
    scores: { performance: { before: 0.5, after: 0.42, delta: -0.08 } },
    metrics: { lcp: { before: 5200, after: 4800, delta: -400 } }
  },
  audits: [
    {
      id: 'render-blocking-resources',
      title: 'Eliminate render-blocking resources',
      description: 'Resources are blocking the first paint.',
      score: 0.3,
      status: 'failed',
      displayValue: 'Potential savings of 1,200 ms',
      categoryIds: ['performance'],
      weight: 0,
      savingsMs: 1200,
      metricIds: ['lcp', 'fcp']
    },
    {
      id: 'uses-responsive-images',
      title: 'Properly size images',
      description: 'Serve images that are appropriately sized.',
      score: 0.6,
      status: 'warning',
      categoryIds: ['performance'],
      weight: 0
    },
    {
      id: 'image-alt',
      title: 'Image elements have [alt] attributes',
      description: 'Informative elements should aim for short text.',
      score: 1,
      status: 'passed',
      categoryIds: ['accessibility'],
      weight: 10
    },
    {
      id: 'video-caption',
      title: 'Videos have captions',
      description: 'No videos on the page.',
      score: null,
      status: 'not-applicable',
      categoryIds: ['accessibility'],
      weight: 0
    },
    {
      id: 'document-title',
      title: 'Document has a <title> element',
      description: 'The title gives screen reader users an overview.',
      score: 0,
      status: 'failed',
      categoryIds: ['seo', 'accessibility'],
      weight: 1
    }
  ]
}

export const SAMPLE_SUMMARY: LighthouseSummary = {
  id: 'run-2',
  runId: 'run-2',
  markdown: 'Fix the **hero image** first.',
  author: { kind: 'agent', name: 'Claude' },
  updatedAt: Date.UTC(2026, 11, 2, 10, 0)
}

export const SAMPLE_NOTES: LighthouseNote[] = [
  {
    id: 'note-1',
    runId: 'run-2',
    target: { kind: 'metric', metricId: 'lcp' },
    markdown: 'LCP is the hero image.',
    author: { kind: 'agent', name: 'Codex' },
    createdAt: Date.UTC(2026, 11, 2, 10, 5)
  },
  {
    id: 'note-2',
    runId: 'run-2',
    target: { kind: 'audit', auditId: 'render-blocking-resources' },
    markdown: 'Inline the critical CSS.',
    author: { kind: 'user' },
    createdAt: Date.UTC(2026, 11, 2, 10, 6)
  },
  {
    id: 'note-3',
    runId: 'run-2',
    target: { kind: 'audit', auditId: 'document-title' },
    markdown: 'Title is set by the theme.<script>alert(1)</script>',
    author: { kind: 'user' },
    createdAt: Date.UTC(2026, 11, 2, 10, 7)
  },
  {
    id: 'note-4',
    runId: 'run-2',
    target: { kind: 'run' },
    markdown: 'Tested on staging.',
    author: { kind: 'user' },
    createdAt: Date.UTC(2026, 11, 2, 10, 8)
  },
  {
    id: 'note-other-run',
    runId: 'run-1',
    target: { kind: 'run' },
    markdown: 'Old run note.',
    author: { kind: 'user' },
    createdAt: Date.UTC(2026, 11, 1, 10, 0)
  }
]
