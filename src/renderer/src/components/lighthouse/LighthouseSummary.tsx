// The run's summary at the top of the overview: what matters most and in what order to fix it.
import type React from 'react'
import { useState } from 'react'
import CommentMarkdown from '@/components/sidebar/CommentMarkdown'
import { Button } from '@/components/ui/button'
import { translate } from '@/i18n/i18n'
import type { LighthouseSummary as Summary } from '../../../../shared/lighthouse-types'
import { lighthouseAuthorLabel } from '../../../../shared/lighthouse-export-notes'
import { formatLighthouseNoteTime } from './lighthouse-notes-context'
import { LighthouseNoteEditor } from './LighthouseNoteEditor'
import { LighthouseSection } from './LighthouseSection'

export function LighthouseSummary({
  projectId,
  runId,
  summary
}: {
  projectId: string
  runId: string
  summary: Summary | null
}): React.JSX.Element {
  const [editing, setEditing] = useState(false)
  const save = async (markdown: string): Promise<boolean> => {
    const result = await window.api.projectToolData.save(projectId, 'lighthouse-summaries', {
      id: runId,
      runId,
      markdown,
      author: { kind: 'user' },
      updatedAt: Date.now()
    })
    if (result.ok) {
      setEditing(false)
    }
    return result.ok
  }
  const action = editing ? null : (
    <Button size="xs" variant="ghost" onClick={() => setEditing(true)}>
      {summary
        ? translate('auto.components.lighthouse.LighthouseSummary.edit', 'Edit')
        : translate('auto.components.lighthouse.LighthouseSummary.write', 'Write summary')}
    </Button>
  )
  return (
    <LighthouseSection
      title={translate('auto.components.lighthouse.LighthouseSummary.title', 'Summary')}
      action={action}
    >
      {editing ? (
        <LighthouseNoteEditor
          initial={summary?.markdown ?? ''}
          placeholder={translate(
            'auto.components.lighthouse.LighthouseSummary.placeholder',
            'What matters most on this page, and in what order to fix it.'
          )}
          onSave={save}
          onCancel={() => setEditing(false)}
        />
      ) : summary ? (
        <div data-testid="lighthouse-summary">
          <CommentMarkdown content={summary.markdown} variant="document" className="text-sm" />
          <div className="mt-2 text-xs text-muted-foreground">
            {lighthouseAuthorLabel(summary.author, translate)} ·{' '}
            {formatLighthouseNoteTime(summary.updatedAt)}
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          {translate(
            'auto.components.lighthouse.LighthouseSummary.empty',
            'No summary yet. Write one, or ask an agent to.'
          )}
        </p>
      )}
    </LighthouseSection>
  )
}
