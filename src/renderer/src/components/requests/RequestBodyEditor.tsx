// Body tab: none, JSON, url-encoded form, or raw text with its own content type.
import type React from 'react'
import { useRef } from 'react'
import { translate } from '@/i18n/i18n'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import type { HttpMethod, RequestBody } from '../../../../shared/requests-types'
import { methodAllowsBody } from '../../../../shared/request-message'
import { RequestBodyCodeEditor } from './RequestBodyCodeEditor'
import { RequestKeyValueRows } from './RequestKeyValueRows'
import { responseLanguage } from './request-response-view'

type BodyKind = RequestBody['kind']

// Format names and MIME types read the same in every language.
const JSON_LABEL = 'JSON'
const DEFAULT_RAW_TYPE = 'text/plain'
const RAW_TYPES = [
  'text/plain',
  'application/xml',
  'text/xml',
  'text/html',
  'text/css',
  'application/javascript',
  'application/x-www-form-urlencoded',
  'application/octet-stream'
]

type Props = {
  method: HttpMethod
  body: RequestBody
  onChange: (body: RequestBody) => void
}

function bodyText(body: RequestBody): string {
  return body.kind === 'json' || body.kind === 'raw' ? body.text : ''
}

function jsonProblem(text: string): string | null {
  if (!text.trim()) {
    return null
  }
  try {
    // Unquoted {{variables}} are filled in before sending, so they are not errors.
    JSON.parse(text.replace(/\{\{[^{}]*\}\}/g, '0'))
    return null
  } catch (error) {
    return error instanceof Error ? error.message : String(error)
  }
}

export function RequestBodyEditor({ method, body, onChange }: Props): React.JSX.Element {
  // Switching kinds and back restores what was there.
  const remembered = useRef<Partial<Record<BodyKind, RequestBody>>>({})
  const switchTo = (kind: BodyKind): void => {
    remembered.current[body.kind] = body
    const previous = remembered.current[kind]
    if (previous) {
      onChange(previous)
    } else if (kind === 'none') {
      onChange({ kind: 'none' })
    } else if (kind === 'form') {
      onChange({ kind: 'form', fields: [] })
    } else if (kind === 'json') {
      onChange({ kind: 'json', text: bodyText(body) })
    } else {
      onChange({ kind: 'raw', contentType: DEFAULT_RAW_TYPE, text: bodyText(body) })
    }
  }
  const problem = body.kind === 'json' ? jsonProblem(body.text) : null
  const bodyLabel = translate('auto.components.requests.RequestBodyEditor.bodyText', 'Body')
  const rawTypes =
    body.kind === 'raw' && !RAW_TYPES.includes(body.contentType)
      ? [body.contentType, ...RAW_TYPES]
      : RAW_TYPES

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex min-h-8 items-center gap-2">
        <ToggleGroup
          type="single"
          variant="segmented"
          size="sm"
          value={body.kind}
          onValueChange={(value) => value && switchTo(value as BodyKind)}
          className="w-72"
        >
          <ToggleGroupItem value="none">
            {translate('auto.components.requests.RequestBodyEditor.none', 'None')}
          </ToggleGroupItem>
          <ToggleGroupItem value="json">{JSON_LABEL}</ToggleGroupItem>
          <ToggleGroupItem value="form">
            {translate('auto.components.requests.RequestBodyEditor.form', 'Form')}
          </ToggleGroupItem>
          <ToggleGroupItem value="raw">
            {translate('auto.components.requests.RequestBodyEditor.raw', 'Raw')}
          </ToggleGroupItem>
        </ToggleGroup>
        <div className="ml-auto flex min-w-0 items-center gap-2">
          {body.kind === 'json' && problem ? (
            <span className="truncate text-xs text-status-danger">{problem}</span>
          ) : null}
          {body.kind === 'json' ? (
            <Button
              variant="ghost"
              size="xs"
              disabled={!body.text.trim() || jsonProblem(body.text.replace(/\{\{/g, '')) !== null}
              onClick={() =>
                onChange({ kind: 'json', text: JSON.stringify(JSON.parse(body.text), null, 2) })
              }
            >
              {translate('auto.components.requests.RequestBodyEditor.format', 'Format')}
            </Button>
          ) : null}
          {body.kind === 'raw' ? (
            <Select
              value={body.contentType}
              onValueChange={(contentType) => onChange({ ...body, contentType })}
            >
              <SelectTrigger
                size="sm"
                className="font-mono text-xs"
                aria-label={translate(
                  'auto.components.requests.RequestBodyEditor.contentType',
                  'Content type'
                )}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {rawTypes.map((type) => (
                  <SelectItem key={type} value={type} className="font-mono text-xs">
                    {type}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}
        </div>
      </div>
      {!methodAllowsBody(method) && body.kind !== 'none' ? (
        <p className="text-xs text-muted-foreground">
          {translate(
            'auto.components.requests.RequestBodyEditor.noBodyForMethod',
            '{{value0}} requests are sent without a body.',
            { value0: method }
          )}
        </p>
      ) : null}
      {body.kind === 'none' ? (
        <p className="py-6 text-center text-xs text-muted-foreground">
          {translate(
            'auto.components.requests.RequestBodyEditor.noBody',
            'This request has no body.'
          )}
        </p>
      ) : null}
      {body.kind === 'form' ? (
        <RequestKeyValueRows
          rows={body.fields}
          onChange={(fields) => onChange({ kind: 'form', fields })}
          namePlaceholder={translate(
            'auto.components.requests.RequestBodyEditor.fieldName',
            'Field'
          )}
          valuePlaceholder={translate(
            'auto.components.requests.RequestBodyEditor.fieldValue',
            'Value'
          )}
        />
      ) : null}
      {body.kind === 'json' || body.kind === 'raw' ? (
        <RequestBodyCodeEditor
          value={body.text}
          language={body.kind === 'json' ? 'json' : responseLanguage(body.contentType, body.text)}
          onChange={(text) => onChange({ ...body, text })}
          ariaLabel={bodyLabel}
        />
      ) : null}
    </div>
  )
}
