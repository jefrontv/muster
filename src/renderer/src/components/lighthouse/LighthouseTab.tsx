// Lighthouse tab: runs Lighthouse against a URL and shows the overview. Placeholder until the runner lands.
import type React from 'react'
import { translate } from '@/i18n/i18n'
import { DotEmptyMark } from '../brand/dot-empty-mark'

export type LighthouseTabProps = {
  fileId: string
  worktreeId: string
  runId?: string
  url?: string
}

export default function LighthouseTab({
  fileId,
  runId,
  url
}: LighthouseTabProps): React.JSX.Element {
  return (
    <div
      className="flex h-full flex-col items-center justify-center gap-1 bg-editor-surface p-6 text-center"
      data-testid="lighthouse-tab"
      data-file-id={fileId}
      data-run-id={runId}
    >
      <DotEmptyMark className="mb-3" />
      <h2 className="text-sm font-medium text-foreground">
        {translate('auto.components.lighthouse.LighthouseTab.emptyTitle', 'New Lighthouse test')}
      </h2>
      <p className="text-xs text-muted-foreground">
        {url ??
          translate(
            'auto.components.lighthouse.LighthouseTab.emptyBody',
            'Run Lighthouse against a URL to see scores and insights.'
          )}
      </p>
    </div>
  )
}
