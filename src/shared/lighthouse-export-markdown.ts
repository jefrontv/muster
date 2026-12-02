// Markdown for Save to Pages: the overview's scores, vitals, insights and comparison, with every note.
import {
  buildLighthouseExportContent,
  type LighthouseExportInput,
  type LighthouseExportNote
} from './lighthouse-export-content'

const cell = (value: string): string => value.replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ')

function quoteNote(note: LighthouseExportNote): string {
  const body = note.markdown
    .trim()
    .split('\n')
    .map((line) => (line ? `> ${line}` : '>'))
    .join('\n')
  return `${body}\n>\n> _${note.author}, ${note.time}_`
}

const quoteNotes = (notes: readonly LighthouseExportNote[]): string[] =>
  notes.map((note) => quoteNote(note))

export function buildLighthouseOverviewMarkdown(input: LighthouseExportInput): string {
  const c = buildLighthouseExportContent(input)
  const out: string[] = [`# ${c.title}: ${c.url}`, c.meta]
  if (c.browserWarning) {
    out.push(`> ${c.browserWarning}`)
  }
  if (c.summary) {
    out.push(
      `## ${c.headings.summary}`,
      c.summary.markdown.trim(),
      `_${c.summary.author}, ${c.summary.time}_`
    )
  }
  if (c.runNotes.length > 0) {
    out.push(`## ${c.headings.runNotes}`, ...quoteNotes(c.runNotes))
  }
  if (c.scores.length > 0) {
    out.push(
      `## ${c.headings.scores}`,
      [
        '| | |',
        '| --- | ---: |',
        ...c.scores.map((s) => `| ${cell(s.label)} | ${s.percent ?? '-'} |`)
      ].join('\n')
    )
  }
  if (c.vitals.length > 0) {
    out.push(
      `## ${c.headings.vitals}`,
      [
        '| | | |',
        '| --- | ---: | --- |',
        ...c.vitals.map((v) => `| ${cell(v.label)} | ${v.value} | ${cell(v.ratingLabel)} |`)
      ].join('\n')
    )
    for (const vital of c.vitals.filter((v) => v.notes.length > 0)) {
      out.push(`**${vital.label}**`, ...quoteNotes(vital.notes))
    }
  }
  if (c.insights.length > 0) {
    out.push(`## ${c.headings.insights}`)
    c.insights.forEach((insight, index) => {
      const savings = insight.savings ? ` (${insight.savings})` : ''
      out.push(`${index + 1}. **${insight.title}**${savings}: ${insight.detail.trim()}`)
      for (const entry of insight.notes) {
        out.push(`**${entry.audit}**`, ...quoteNotes(entry.notes))
      }
    })
  }
  if (c.comparison && c.comparison.rows.length > 0) {
    out.push(
      `## ${c.headings.comparison}`,
      c.comparison.since,
      [
        '| | | | |',
        '| --- | ---: | ---: | ---: |',
        ...c.comparison.rows.map(
          (row) => `| ${cell(row.label)} | ${row.before} | ${row.after} | ${row.delta} |`
        )
      ].join('\n')
    )
  }
  if (c.auditNotes.length > 0) {
    out.push(`## ${c.headings.auditNotes}`)
    for (const entry of c.auditNotes) {
      out.push(`**${entry.audit}**`, ...quoteNotes(entry.notes))
    }
  }
  return `${out.join('\n\n')}\n`
}
