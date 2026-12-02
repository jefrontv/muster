// Self-contained HTML of a Lighthouse overview with notes, for sharing and for the PDF export.
import {
  buildLighthouseExportContent,
  type LighthouseExportInput,
  type LighthouseExportNote
} from './lighthouse-export-content'

export function escapeLighthouseHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** Notes and summaries are Markdown; the renderer passes a full Markdown renderer, tests use the plain one. */
export type LighthouseMarkdownToHtml = (markdown: string) => string

/** Escaped text with paragraphs and line breaks kept. */
export const plainLighthouseMarkdownHtml: LighthouseMarkdownToHtml = (markdown) =>
  markdown
    .trim()
    .split(/\n\s*\n/)
    .map((block) => `<p>${escapeLighthouseHtml(block).replace(/\n/g, '<br>')}</p>`)
    .join('')

const STYLE = `
:root{--fg:#171717;--muted:#525252;--border:#e5e5e5;--surface:#fafafa;--good:#15803d;--average:#b45309;--poor:#b91c1c}
*{box-sizing:border-box}
body{margin:0;font:14px/1.55 Geist,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:var(--fg);background:#fff}
main{max-width:880px;margin:0 auto;padding:40px 32px}
h1{font-size:22px;font-weight:600;margin:0 0 4px}
h2{font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.05em;color:var(--muted);margin:32px 0 12px;padding-bottom:6px;border-bottom:1px solid var(--border)}
.meta{color:var(--muted);font-size:12px;word-break:break-all}
.warning{margin:16px 0;padding:10px 12px;border:1px solid color-mix(in srgb,var(--average) 25%,transparent);background:color-mix(in srgb,var(--average) 10%,transparent);border-radius:8px;font-size:13px}
.scores{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}
.score{border:1px solid var(--border);border-radius:12px;padding:16px;text-align:center}
.score b{display:block;font-size:30px;font-weight:600;font-variant-numeric:tabular-nums}
.score span{font-size:12px;color:var(--muted)}
.good{color:var(--good)}.average,.needs-improvement{color:var(--average)}.poor{color:var(--poor)}.none,.same{color:var(--muted)}
.better{color:var(--good)}.worse{color:var(--poor)}
table{width:100%;border-collapse:collapse;font-size:13px}
th,td{text-align:left;padding:6px 8px;border-bottom:1px solid var(--border)}
th{font-weight:600;color:var(--muted);font-size:12px}
td.num,th.num{text-align:right;font-variant-numeric:tabular-nums}
ol{padding-left:20px}ol li{margin-bottom:12px}
.savings{color:var(--muted);font-size:12px}
.note{margin:8px 0 8px 0;padding:8px 12px;border-left:3px solid var(--border);background:var(--surface);border-radius:0 8px 8px 0}
.note p{margin:0 0 6px}.note .by{color:var(--muted);font-size:12px}
.audit{font-weight:600;margin-top:12px}
a{color:inherit}
code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px}
@media print{main{padding:0}.score,.note{break-inside:avoid}}
`

function notesHtml(
  notes: readonly LighthouseExportNote[],
  renderMarkdown: LighthouseMarkdownToHtml
): string {
  return notes
    .map(
      (note) =>
        `<div class="note">${renderMarkdown(note.markdown)}<div class="by">${escapeLighthouseHtml(note.author)}, ${escapeLighthouseHtml(note.time)}</div></div>`
    )
    .join('')
}

const section = (heading: string, body: string): string =>
  `<section><h2>${escapeLighthouseHtml(heading)}</h2>${body}</section>`

export function buildLighthouseOverviewHtml(
  input: LighthouseExportInput,
  renderMarkdown: LighthouseMarkdownToHtml = plainLighthouseMarkdownHtml
): string {
  const c = buildLighthouseExportContent(input)
  const e = escapeLighthouseHtml
  const parts: string[] = [
    `<h1>${e(c.title)}</h1><div class="meta">${e(c.url)}<br>${e(c.meta)}</div>`
  ]
  if (c.browserWarning) {
    parts.push(`<div class="warning">${e(c.browserWarning)}</div>`)
  }
  if (c.summary) {
    parts.push(section(c.headings.summary, notesHtml([c.summary], renderMarkdown)))
  }
  if (c.runNotes.length > 0) {
    parts.push(section(c.headings.runNotes, notesHtml(c.runNotes, renderMarkdown)))
  }
  if (c.scores.length > 0) {
    const cards = c.scores
      .map(
        (s) =>
          `<div class="score"><b class="${s.band}">${s.percent ?? '-'}</b><span>${e(s.label)}</span></div>`
      )
      .join('')
    parts.push(section(c.headings.scores, `<div class="scores">${cards}</div>`))
  }
  if (c.vitals.length > 0) {
    const rows = c.vitals
      .map(
        (v) =>
          `<tr><td>${e(v.label)}${notesHtml(v.notes, renderMarkdown)}</td><td class="num">${e(v.value)}</td><td class="${v.rating}">${e(v.ratingLabel)}</td></tr>`
      )
      .join('')
    parts.push(section(c.headings.vitals, `<table>${rows}</table>`))
  }
  if (c.insights.length > 0) {
    const items = c.insights
      .map((insight) => {
        const savings = insight.savings ? ` <span class="savings">${e(insight.savings)}</span>` : ''
        const notes = insight.notes
          .map(
            (entry) =>
              `<div class="audit">${e(entry.audit)}</div>${notesHtml(entry.notes, renderMarkdown)}`
          )
          .join('')
        return `<li><strong>${e(insight.title)}</strong>${savings}${renderMarkdown(insight.detail)}${notes}</li>`
      })
      .join('')
    parts.push(section(c.headings.insights, `<ol>${items}</ol>`))
  }
  if (c.comparison && c.comparison.rows.length > 0) {
    const rows = c.comparison.rows
      .map(
        (row) =>
          `<tr><td>${e(row.label)}</td><td class="num">${e(row.before)}</td><td class="num">${e(row.after)}</td><td class="num ${row.direction}">${e(row.delta)}</td></tr>`
      )
      .join('')
    parts.push(
      section(
        c.headings.comparison,
        `<p class="meta">${e(c.comparison.since)}</p><table>${rows}</table>`
      )
    )
  }
  if (c.auditNotes.length > 0) {
    const body = c.auditNotes
      .map(
        (entry) =>
          `<div class="audit">${e(entry.audit)}</div>${notesHtml(entry.notes, renderMarkdown)}`
      )
      .join('')
    parts.push(section(c.headings.auditNotes, body))
  }
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(`${c.title}: ${c.url}`)}</title><style>${STYLE}</style></head><body><main>${parts.join('')}</main></body></html>`
}
