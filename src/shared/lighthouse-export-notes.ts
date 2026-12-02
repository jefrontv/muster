// Note grouping and author labels for Lighthouse notes, shared by the tab and its exports.
import type { LighthouseAuthor, LighthouseNote, LighthouseNoteTarget } from './lighthouse-types'
import type { LighthouseTranslate } from './lighthouse-export-ratings'

export function lighthouseNoteTargetKey(target: LighthouseNoteTarget): string {
  switch (target.kind) {
    case 'run':
      return 'run'
    case 'audit':
      return `audit:${target.auditId}`
    case 'metric':
      return `metric:${target.metricId}`
  }
}

/** Notes for one run keyed by target, oldest first within each target. */
export function groupLighthouseNotes(
  notes: readonly LighthouseNote[],
  runId: string
): Map<string, LighthouseNote[]> {
  const groups = new Map<string, LighthouseNote[]>()
  const sorted = notes
    .filter((note) => note.runId === runId)
    .sort((a, b) => a.createdAt - b.createdAt)
  for (const note of sorted) {
    const key = lighthouseNoteTargetKey(note.target)
    const list = groups.get(key)
    if (list) {
      list.push(note)
    } else {
      groups.set(key, [note])
    }
  }
  return groups
}

export function lighthouseAuthorLabel(author: LighthouseAuthor, t: LighthouseTranslate): string {
  return author.kind === 'agent'
    ? author.name.trim() || t('auto.components.lighthouse.labels.agent', 'Agent')
    : t('auto.components.lighthouse.labels.you', 'You')
}
