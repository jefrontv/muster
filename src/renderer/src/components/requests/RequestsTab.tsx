// Requests tab: a small HTTP client per project. Placeholder until the request editor lands.
import type React from 'react'
import { translate } from '@/i18n/i18n'
import { DotEmptyMark } from '../brand/dot-empty-mark'

export type RequestsTabProps = {
  fileId: string
  worktreeId: string
  requestId?: string
}

export default function RequestsTab({ fileId, requestId }: RequestsTabProps): React.JSX.Element {
  return (
    <div
      className="flex h-full flex-col items-center justify-center gap-1 bg-editor-surface p-6 text-center"
      data-testid="requests-tab"
      data-file-id={fileId}
      data-request-id={requestId}
    >
      <DotEmptyMark className="mb-3" />
      <h2 className="text-sm font-medium text-foreground">
        {translate('auto.components.requests.RequestsTab.emptyTitle', 'New request')}
      </h2>
      <p className="text-xs text-muted-foreground">
        {translate(
          'auto.components.requests.RequestsTab.emptyBody',
          'Build an HTTP request and send it from here.'
        )}
      </p>
    </div>
  )
}
