import { describe, expect, it } from 'vitest'
import { buildLighthouseOverviewHtml, plainLighthouseMarkdownHtml } from './lighthouse-export-html'
import { buildLighthouseOverviewMarkdown } from './lighthouse-export-markdown'
import { SAMPLE_NOTES, SAMPLE_OVERVIEW, SAMPLE_SUMMARY } from './lighthouse-export-fixture'

const input = { overview: SAMPLE_OVERVIEW, summary: SAMPLE_SUMMARY, notes: SAMPLE_NOTES }

describe('buildLighthouseOverviewMarkdown', () => {
  const md = buildLighthouseOverviewMarkdown(input)

  it('has the summary, scores, vitals and comparison', () => {
    expect(md).toContain('# Lighthouse overview: https://example.com/')
    expect(md).toContain(
      '## Summary\n\nFix the **hero image** first.\n\n_Claude, 2026-12-02 10:00_'
    )
    expect(md).toContain('| Performance | 42 |')
    expect(md).toContain('| Largest Contentful Paint | 4.8 s | Poor |')
    expect(md).toContain('| Performance | 50 | 42 | -8 |')
    expect(md).toContain('| Largest Contentful Paint | 5.2 s | 4.8 s | -400 ms |')
  })

  it('ranks insights with savings and quotes their audit notes', () => {
    expect(md).toContain('1. **Eliminate render-blocking resources** (1.2 s): Two stylesheets')
    expect(md).toContain('2. **Serve smaller images** (1.4 MiB)')
    expect(md).toContain('> Inline the critical CSS.\n>\n> _You, 2026-12-02 10:06_')
  })

  it('keeps notes for other audits, metrics and the run, but not other runs', () => {
    expect(md).toContain('## Notes on audits\n\n**Document has a <title> element**')
    expect(md).toContain('> LCP is the hero image.')
    expect(md).toContain('> Tested on staging.')
    expect(md).not.toContain('Old run note.')
  })

  it('skips empty sections', () => {
    const bare = buildLighthouseOverviewMarkdown({
      overview: { ...SAMPLE_OVERVIEW, insights: [], comparison: null },
      summary: null,
      notes: []
    })
    expect(bare).not.toContain('## Summary')
    expect(bare).not.toContain('## Insights')
    expect(bare).not.toContain('## Compared with the last run')
    expect(bare).not.toContain('## Notes on audits')
  })

  it('warns about the Electron fallback', () => {
    const fallback = buildLighthouseOverviewMarkdown({
      ...input,
      overview: { ...SAMPLE_OVERVIEW, run: { ...SAMPLE_OVERVIEW.run, browser: 'electron' } }
    })
    expect(fallback).toContain('> Chrome was not found')
  })
})

describe('buildLighthouseOverviewHtml', () => {
  const html = buildLighthouseOverviewHtml(input)

  it('is a standalone styled document', () => {
    expect(html.startsWith('<!doctype html>')).toBe(true)
    expect(html).toContain('<style>')
    expect(html).not.toMatch(/<link|<script src/)
    expect(html).toContain('<title>Lighthouse overview: https://example.com/</title>')
  })

  it('renders scores with bands, vitals and deltas', () => {
    expect(html).toContain('<b class="poor">42</b>')
    expect(html).toContain('<b class="good">100</b>')
    expect(html).toContain('<td class="poor">Poor</td>')
    expect(html).toContain('<td class="num worse">-8</td>')
    expect(html).toContain('<td class="num better">-400 ms</td>')
  })

  it('escapes note text by default and uses the given Markdown renderer', () => {
    expect(html).toContain('<p>Fix the **hero image** first.</p>')
    expect(html).toContain('Document has a &lt;title&gt; element')
    expect(html).not.toContain('<script>alert(1)</script>')
    expect(html).toContain('&lt;script&gt;')
    const custom = buildLighthouseOverviewHtml(input, (md) => `<em>${md.length}</em>`)
    expect(custom).toContain('<em>29</em>')
  })

  it('keeps paragraphs and line breaks in plain mode', () => {
    expect(plainLighthouseMarkdownHtml('a\nb\n\nc')).toBe('<p>a<br>b</p><p>c</p>')
  })
})
