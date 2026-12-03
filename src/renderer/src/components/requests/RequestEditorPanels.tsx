// Params, Headers and Body for the request being edited.
import type React from 'react'
import { translate } from '@/i18n/i18n'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type {
  RequestBody,
  RequestCapture,
  RequestHeader,
  RequestQueryParam
} from '../../../../shared/requests-types'
import type { RequestDraft } from './request-draft'
import { RequestBodyEditor } from './RequestBodyEditor'
import { RequestCaptureRows } from './RequestCaptureRows'
import { RequestContentTypeHint } from './RequestContentTypeHint'
import { RequestKeyValueRows } from './RequestKeyValueRows'

type Props = {
  draft: RequestDraft
  onQueryParamsChange: (rows: RequestQueryParam[]) => void
  onHeadersChange: (rows: RequestHeader[]) => void
  onCapturesChange: (captures: RequestCapture[]) => void
  onBodyChange: (body: RequestBody) => void
  onSoapStarter: () => void
}

function TabBadge({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <span className="rounded-sm bg-foreground/[0.07] px-1 py-px text-2xs leading-none font-medium tabular-nums text-muted-foreground">
      {children}
    </span>
  )
}

function bodyKindLabel(body: RequestBody): string | null {
  switch (body.kind) {
    case 'none':
      return null
    case 'json':
      return 'JSON'
    case 'form':
      return translate('auto.components.requests.RequestBodyEditor.form', 'Form')
    case 'raw':
      return translate('auto.components.requests.RequestBodyEditor.raw', 'Raw')
  }
}

function Count({ rows }: { rows: readonly { enabled: boolean }[] }): React.JSX.Element | null {
  const count = rows.filter((row) => row.enabled).length
  return count > 0 ? <TabBadge>{count}</TabBadge> : null
}

export function RequestEditorPanels({
  draft,
  onQueryParamsChange,
  onHeadersChange,
  onBodyChange,
  onSoapStarter,
  onCapturesChange
}: Props): React.JSX.Element {
  const name = translate('auto.components.requests.RequestEditorPanels.name', 'Name')
  const value = translate('auto.components.requests.RequestEditorPanels.value', 'Value')
  return (
    <Tabs defaultValue="params" className="flex min-h-0 flex-1 flex-col gap-2">
      <TabsList variant="line">
        <TabsTrigger value="params">
          {translate('auto.components.requests.RequestEditorPanels.params', 'Params')}
          <Count rows={draft.queryParams} />
        </TabsTrigger>
        <TabsTrigger value="headers">
          {translate('auto.components.requests.RequestEditorPanels.headers', 'Headers')}
          <Count rows={draft.headers} />
        </TabsTrigger>
        <TabsTrigger value="body">
          {translate('auto.components.requests.RequestEditorPanels.body', 'Body')}
          {bodyKindLabel(draft.body) ? <TabBadge>{bodyKindLabel(draft.body)}</TabBadge> : null}
        </TabsTrigger>
        <TabsTrigger value="capture">
          {translate('auto.components.requests.RequestEditorPanels.capture', 'Capture')}
          <Count rows={draft.captures} />
        </TabsTrigger>
      </TabsList>
      <TabsContent value="params" className="min-h-0 flex-1 overflow-y-auto scrollbar-sleek">
        <RequestKeyValueRows
          rows={draft.queryParams}
          onChange={onQueryParamsChange}
          namePlaceholder={name}
          valuePlaceholder={value}
        />
      </TabsContent>
      <TabsContent value="headers" className="min-h-0 flex-1 overflow-y-auto scrollbar-sleek">
        <RequestKeyValueRows
          rows={draft.headers}
          onChange={onHeadersChange}
          namePlaceholder={translate(
            'auto.components.requests.RequestEditorPanels.header',
            'Header'
          )}
          valuePlaceholder={value}
        />
        <RequestContentTypeHint draft={draft} />
      </TabsContent>
      <TabsContent
        value="body"
        className="flex min-h-0 flex-1 flex-col overflow-y-auto scrollbar-sleek"
      >
        <RequestBodyEditor
          method={draft.method}
          body={draft.body}
          onChange={onBodyChange}
          onSoapStarter={onSoapStarter}
        />
      </TabsContent>
      <TabsContent value="capture" className="min-h-0 flex-1 overflow-y-auto scrollbar-sleek">
        <RequestCaptureRows captures={draft.captures} onChange={onCapturesChange} />
      </TabsContent>
    </Tabs>
  )
}
