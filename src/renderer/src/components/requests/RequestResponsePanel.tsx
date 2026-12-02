// Status, time, size, headers and body of the last response.
import type React from 'react'
import { Loader2 } from 'lucide-react'
import { translate } from '@/i18n/i18n'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { RequestSendResult } from '../../../../shared/requests-types'
import { RequestResponseBody } from './RequestResponseBody'
import { RequestResponseImage } from './RequestResponseImage'
import {
  formatByteSize,
  formatDuration,
  responseHeader,
  responseLanguage,
  statusTone
} from './request-response-view'

type Props = {
  response: RequestSendResult | null
  sending: boolean
  onCancel: () => void
}

function Placeholder({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-xs text-muted-foreground">
      {children}
    </div>
  )
}

export function RequestResponsePanel({ response, sending, onCancel }: Props): React.JSX.Element {
  if (sending) {
    return (
      <Placeholder>
        <Loader2 className="size-4 animate-spin" />
        <span>
          {translate('auto.components.requests.RequestResponsePanel.sending', 'Sending…')}
        </span>
        <Button variant="ghost" size="xs" onClick={onCancel}>
          {translate('auto.components.requests.RequestResponsePanel.cancel', 'Cancel')}
        </Button>
      </Placeholder>
    )
  }
  if (!response) {
    return (
      <Placeholder>
        {translate(
          'auto.components.requests.RequestResponsePanel.empty',
          'Send the request to see the response here.'
        )}
      </Placeholder>
    )
  }
  if (response.error) {
    return (
      <Placeholder>
        <span className="font-medium text-status-danger">
          {translate('auto.components.requests.RequestResponsePanel.failed', 'No response')}
        </span>
        <span className="max-w-xl break-words font-mono">{response.error}</span>
      </Placeholder>
    )
  }
  const contentType = responseHeader(response.headers, 'content-type')
  const binary = response.body.text.length === 0 && response.sizeBytes > 0
  return (
    <Tabs defaultValue="body" className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex items-center gap-3">
        <TabsList variant="line">
          <TabsTrigger value="body">
            {translate('auto.components.requests.RequestResponsePanel.body', 'Body')}
          </TabsTrigger>
          <TabsTrigger value="headers">
            {translate('auto.components.requests.RequestResponsePanel.headers', 'Headers')}
            <span className="text-2xs tabular-nums text-muted-foreground">
              {response.headers.length}
            </span>
          </TabsTrigger>
        </TabsList>
        <div className="ml-auto flex items-center gap-3 text-xs tabular-nums text-muted-foreground">
          <Badge variant={statusTone(response.status)} className="font-mono tabular-nums">
            {response.status} {response.statusText}
          </Badge>
          <span>{formatDuration(response.durationMs)}</span>
          <span>{formatByteSize(response.sizeBytes)}</span>
          {response.body.truncated ? (
            <Badge variant="muted">
              {translate('auto.components.requests.RequestResponsePanel.truncated', 'Truncated')}
            </Badge>
          ) : null}
        </div>
      </div>
      <TabsContent value="body" className="min-h-0 flex-1 overflow-hidden rounded-md">
        {response.body.image ? (
          <RequestResponseImage image={response.body.image} source={response.body.text} />
        ) : binary ? (
          <Placeholder>
            {translate(
              'auto.components.requests.RequestResponsePanel.binary',
              'Binary response ({{value0}}), not shown.',
              { value0: contentType ?? formatByteSize(response.sizeBytes) }
            )}
          </Placeholder>
        ) : (
          <RequestResponseBody
            text={response.body.text}
            language={responseLanguage(contentType, response.body.text)}
          />
        )}
      </TabsContent>
      <TabsContent value="headers" className="min-h-0 flex-1 overflow-y-auto scrollbar-sleek">
        <dl className="grid grid-cols-[minmax(8rem,auto)_1fr] gap-x-4 gap-y-1 font-mono text-xs">
          {response.headers.map((header, index) => (
            <div key={index} className="contents">
              <dt className="text-muted-foreground">{header.name}</dt>
              <dd className="break-all text-foreground">{header.value}</dd>
            </div>
          ))}
        </dl>
      </TabsContent>
    </Tabs>
  )
}
