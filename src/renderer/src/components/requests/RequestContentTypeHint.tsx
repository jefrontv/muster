// Says which Content-Type is sent when the body would add one, so a header and body type never silently disagree.
import type React from 'react'
import { translate } from '@/i18n/i18n'
import { contentTypesDiffer, requestContentTypeChoice } from '../../../../shared/request-message'
import type { RequestDraft } from './request-draft'

export function RequestContentTypeHint({
  draft
}: {
  draft: RequestDraft
}): React.JSX.Element | null {
  const choice = requestContentTypeChoice(draft)
  if (choice.body === null) {
    return null
  }
  if (choice.header === null) {
    return (
      <p className="px-3 py-2 text-xs text-muted-foreground">
        {translate(
          'auto.components.requests.RequestContentTypeHint.fromBody',
          'Content-Type: {{value0}} is added from the body.',
          { value0: choice.body }
        )}
      </p>
    )
  }
  if (!contentTypesDiffer(choice)) {
    return null
  }
  return (
    <p className="px-3 py-2 text-xs text-status-attention">
      {translate(
        'auto.components.requests.RequestContentTypeHint.overridden',
        'This Content-Type header is sent. The body type ({{value0}}) is ignored.',
        { value0: choice.body }
      )}
    </p>
  )
}
