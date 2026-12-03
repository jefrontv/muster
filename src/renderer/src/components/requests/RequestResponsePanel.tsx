// Status, time, size, headers and body of the last response.
import type React from 'react'
import { useMemo, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { translate } from '@/i18n/i18n'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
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
import { isXmlContentType } from './xml-response-format'
import {
  readXmlResponseView,
  writeXmlResponseView,
  xmlResponseDisplay,
  type XmlResponseView
} from './xml-response-view'

// Format name reads the same in every language.
const JSON_LABEL = 'JSON'

type Props = {
  response: RequestSendResult | null
  sending: boolean
  onCancel: () => void
  /** Remembers the XML view per tab, e.g. the tab id. */
  sessionKey?: string
}

function Placeholder({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-xs text-muted-foreground">
      {children}
    </div>
  )
}

function xmlFallbackNote(fallback: 'tooLarge' | 'notWellFormed'): string {
  return fallback === 'tooLarge'
    ? translate('auto.components.requests.RequestResponsePanel.xmlTooLarge', 'Over 2 MB, shown raw')
    : translate(
        'auto.components.requests.RequestResponsePanel.xmlNotWellFormed',
        'Not well-formed XML, shown raw'
      )
}

function XmlViewSwitch({
  value,
  onChange
}: {
  value: XmlResponseView
  onChange: (view: XmlResponseView) => void
}): React.JSX.Element {
  return (
    <ToggleGroup
      type="single"
      variant="segmented"
      size="sm"
      value={value}
      onValueChange={(next) => next && onChange(next as XmlResponseView)}
      className="w-auto"
      aria-label={translate(
        'auto.components.requests.RequestResponsePanel.xmlView',
        'Response view'
      )}
    >
      <ToggleGroupItem value="pretty">
        {translate('auto.components.requests.RequestResponsePanel.xmlPretty', 'Pretty')}
      </ToggleGroupItem>
      <ToggleGroupItem value="raw">
        {translate('auto.components.requests.RequestResponsePanel.xmlRaw', 'Raw')}
      </ToggleGroupItem>
      <ToggleGroupItem value="json">{JSON_LABEL}</ToggleGroupItem>
    </ToggleGroup>
  )
}

export function RequestResponsePanel({
  response,
  sending,
  onCancel,
  sessionKey
}: Props): React.JSX.Element {
  const [tab, setTab] = useState('body')
  // Keyed so a panel reused for another tab picks up that tab's view.
  const [xmlChoice, setXmlChoice] = useState(() => ({
    key: sessionKey,
    view: readXmlResponseView(sessionKey)
  }))
  const xmlView = xmlChoice.key === sessionKey ? xmlChoice.view : readXmlResponseView(sessionKey)
  const chooseXmlView = (view: XmlResponseView): void => {
    writeXmlResponseView(sessionKey, view)
    setXmlChoice({ key: sessionKey, view })
  }
  const contentType = response ? responseHeader(response.headers, 'content-type') : null
  const bodyText = response?.body.text ?? ''
  const showsXml =
    !!response &&
    !response.error &&
    !response.body.image &&
    !!bodyText &&
    isXmlContentType(contentType)
  const xmlDisplay = useMemo(
    () => (showsXml ? xmlResponseDisplay(bodyText, xmlView) : null),
    [showsXml, bodyText, xmlView]
  )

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
  const binary = response.body.text.length === 0 && response.sizeBytes > 0
  return (
    <Tabs value={tab} onValueChange={setTab} className="flex min-h-0 flex-1 flex-col gap-2">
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
        {tab === 'body' && xmlDisplay ? (
          xmlDisplay.fallback ? (
            <span className="text-xs text-muted-foreground">
              {xmlFallbackNote(xmlDisplay.fallback)}
            </span>
          ) : (
            <XmlViewSwitch value={xmlView} onChange={chooseXmlView} />
          )
        ) : null}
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
        ) : xmlDisplay ? (
          <RequestResponseBody text={xmlDisplay.text} language={xmlDisplay.language} />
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
