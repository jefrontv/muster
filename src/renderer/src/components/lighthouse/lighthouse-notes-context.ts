// Notes for the open run, shared by every section that shows notes under its items.
import { createContext, useContext, useMemo } from 'react'
import type { LighthouseNote, LighthouseNoteTarget } from '../../../../shared/lighthouse-types'
import {
  groupLighthouseNotes,
  lighthouseNoteTargetKey
} from '../../../../shared/lighthouse-export-notes'

export type LighthouseNotesApi = {
  notesFor: (target: LighthouseNoteTarget) => LighthouseNote[]
  add: (target: LighthouseNoteTarget, markdown: string) => Promise<boolean>
  update: (note: LighthouseNote, markdown: string) => Promise<boolean>
  remove: (note: LighthouseNote) => Promise<boolean>
}

export const LighthouseNotesContext = createContext<LighthouseNotesApi | null>(null)

export function useLighthouseNotes(): LighthouseNotesApi | null {
  return useContext(LighthouseNotesContext)
}

export function useLighthouseNotesApi(
  projectId: string,
  runId: string,
  notes: readonly LighthouseNote[]
): LighthouseNotesApi {
  return useMemo(() => {
    const grouped = groupLighthouseNotes(notes, runId)
    const store = window.api.projectToolData
    return {
      notesFor: (target) => grouped.get(lighthouseNoteTargetKey(target)) ?? [],
      add: async (target, markdown) =>
        (
          await store.save(projectId, 'lighthouse-notes', {
            runId,
            target,
            markdown,
            author: { kind: 'user' },
            createdAt: Date.now()
          })
        ).ok,
      update: async (note, markdown) =>
        (await store.save(projectId, 'lighthouse-notes', { ...note, markdown })).ok,
      remove: async (note) => (await store.delete(projectId, 'lighthouse-notes', note.id)).ok
    }
  }, [projectId, runId, notes])
}

const timeFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

export function formatLighthouseNoteTime(ms: number): string {
  return timeFormat.format(ms)
}
