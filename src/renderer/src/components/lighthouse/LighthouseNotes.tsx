// Notes under one audit, metric or the run: author and time, Markdown body, and add/edit/delete for your own.
import type React from 'react'
import { useState } from 'react'
import { MessageSquare, Plus } from 'lucide-react'
import CommentMarkdown from '@/components/sidebar/CommentMarkdown'
import { Button } from '@/components/ui/button'
import { translate } from '@/i18n/i18n'
import { cn } from '@/lib/utils'
import type { LighthouseNote, LighthouseNoteTarget } from '../../../../shared/lighthouse-types'
import { lighthouseAuthorLabel } from '../../../../shared/lighthouse-export-notes'
import { formatLighthouseNoteTime, useLighthouseNotes } from './lighthouse-notes-context'
import { LighthouseNoteEditor } from './LighthouseNoteEditor'

function NoteItem({ note }: { note: LighthouseNote }): React.JSX.Element {
  const api = useLighthouseNotes()
  const [editing, setEditing] = useState(false)
  const mine = note.author.kind === 'user'
  if (editing && api) {
    return (
      <LighthouseNoteEditor
        initial={note.markdown}
        placeholder=""
        onCancel={() => setEditing(false)}
        onSave={async (markdown) => {
          const ok = await api.update(note, markdown)
          if (ok) {
            setEditing(false)
          }
          return ok
        }}
      />
    )
  }
  return (
    <div
      className={cn(
        'rounded-lg border-l-2 bg-foreground/[0.03] px-3 py-2',
        mine ? 'border-border' : 'border-status-info'
      )}
      data-testid="lighthouse-note"
    >
      <div className="mb-1 flex items-center gap-2 text-xs text-muted-foreground">
        <span className="font-medium text-foreground">
          {lighthouseAuthorLabel(note.author, translate)}
        </span>
        <span>{formatLighthouseNoteTime(note.createdAt)}</span>
        {mine && api ? (
          <span className="ml-auto flex gap-1">
            <Button size="xs" variant="ghost" onClick={() => setEditing(true)}>
              {translate('auto.components.lighthouse.LighthouseNotes.edit', 'Edit')}
            </Button>
            <Button size="xs" variant="ghost" onClick={() => void api.remove(note)}>
              {translate('auto.components.lighthouse.LighthouseNotes.delete', 'Delete')}
            </Button>
          </span>
        ) : null}
      </div>
      <CommentMarkdown content={note.markdown} className="text-[13px] leading-relaxed" />
    </div>
  )
}

export function LighthouseNotes({
  target,
  className
}: {
  target: LighthouseNoteTarget
  className?: string
}): React.JSX.Element | null {
  const api = useLighthouseNotes()
  const [adding, setAdding] = useState(false)
  if (!api) {
    return null
  }
  const notes = api.notesFor(target)
  return (
    <div className={cn('space-y-2', className)}>
      {notes.map((note) => (
        <NoteItem key={note.id} note={note} />
      ))}
      {adding ? (
        <LighthouseNoteEditor
          initial=""
          placeholder={translate(
            'auto.components.lighthouse.LighthouseNotes.placeholder',
            'What should someone know about this?'
          )}
          onCancel={() => setAdding(false)}
          onSave={async (markdown) => {
            const ok = await api.add(target, markdown)
            if (ok) {
              setAdding(false)
            }
            return ok
          }}
        />
      ) : (
        <Button size="xs" variant="ghost" className="-ml-2" onClick={() => setAdding(true)}>
          <Plus className="size-3.5" />
          {translate('auto.components.lighthouse.LighthouseNotes.add', 'Add note')}
        </Button>
      )}
    </div>
  )
}

/** A small count for collapsed rows, so agent notes are visible without expanding. */
export function LighthouseNoteCount({
  target
}: {
  target: LighthouseNoteTarget
}): React.JSX.Element | null {
  const count = useLighthouseNotes()?.notesFor(target).length ?? 0
  if (count === 0) {
    return null
  }
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full bg-status-info-background px-1.5 text-2xs font-medium text-status-info tabular-nums"
      aria-label={translate('auto.components.lighthouse.LighthouseNotes.count', '{{count}} notes', {
        count
      })}
    >
      <MessageSquare className="size-3" />
      {count}
    </span>
  )
}
