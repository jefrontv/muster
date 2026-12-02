// Markdown textarea with Save and Cancel, for notes and the run summary.
import type React from 'react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { translate } from '@/i18n/i18n'

const isMac = typeof navigator !== 'undefined' && navigator.userAgent.includes('Mac')

export function LighthouseNoteEditor({
  initial,
  placeholder,
  onSave,
  onCancel
}: {
  initial: string
  placeholder: string
  onSave: (markdown: string) => Promise<boolean>
  onCancel: () => void
}): React.JSX.Element {
  const [value, setValue] = useState(initial)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const save = async (): Promise<void> => {
    if (!value.trim() || saving) {
      return
    }
    setSaving(true)
    const ok = await onSave(value.trim())
    setSaving(false)
    setFailed(!ok)
  }
  return (
    <div className="space-y-2">
      <Textarea
        autoFocus
        rows={4}
        value={value}
        placeholder={placeholder}
        aria-invalid={failed || undefined}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && (isMac ? event.metaKey : event.ctrlKey)) {
            event.preventDefault()
            void save()
          } else if (event.key === 'Escape') {
            onCancel()
          }
        }}
      />
      <div className="flex items-center gap-2">
        <Button size="xs" disabled={!value.trim() || saving} onClick={() => void save()}>
          {translate('auto.components.lighthouse.LighthouseNoteEditor.save', 'Save')}
        </Button>
        <Button size="xs" variant="ghost" onClick={onCancel}>
          {translate('auto.components.lighthouse.LighthouseNoteEditor.cancel', 'Cancel')}
        </Button>
        {failed ? (
          <span className="text-xs text-status-danger">
            {translate('auto.components.lighthouse.LighthouseNoteEditor.failed', 'Could not save.')}
          </span>
        ) : (
          <span className="text-[11px] text-muted-foreground">
            {translate(
              'auto.components.lighthouse.LighthouseNoteEditor.hint',
              'Markdown works here.'
            )}
          </span>
        )}
      </div>
    </div>
  )
}
