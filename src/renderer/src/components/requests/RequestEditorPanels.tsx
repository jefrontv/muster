// Params, Headers and Body for the request being edited.
import type React from 'react'
import { translate } from '@/i18n/i18n'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type {
  RequestBody,
  RequestHeader,
  RequestQueryParam
} from '../../../../shared/requests-types'
import type { RequestDraft } from './request-draft'
import { RequestBodyEditor } from './RequestBodyEditor'
import { RequestKeyValueRows } from './RequestKeyValueRows'

type Props = {
  draft: RequestDraft
  onQueryParamsChange: (rows: RequestQueryParam[]) => void
  onHeadersChange: (rows: RequestHeader[]) => void
  onBodyChange: (body: RequestBody) => void
}

function Count({ rows }: { rows: readonly { enabled: boolean }[] }): React.JSX.Element | null {
  const count = rows.filter((row) => row.enabled).length
  return count > 0 ? (
    <span className="text-2xs tabular-nums text-muted-foreground">{count}</span>
  ) : null
}

export function RequestEditorPanels({
  draft,
  onQueryParamsChange,
  onHeadersChange,
  onBodyChange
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
          {draft.body.kind !== 'none' ? (
            <span className="size-1.5 rounded-full bg-foreground/50" />
          ) : null}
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
      </TabsContent>
      <TabsContent
        value="body"
        className="flex min-h-0 flex-1 flex-col overflow-y-auto scrollbar-sleek"
      >
        <RequestBodyEditor method={draft.method} body={draft.body} onChange={onBodyChange} />
      </TabsContent>
    </Tabs>
  )
}
