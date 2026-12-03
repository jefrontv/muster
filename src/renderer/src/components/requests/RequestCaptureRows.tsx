// The Capture tab: which response values to copy into the active environment after each send.
import type React from 'react'
import { X } from 'lucide-react'
import { translate } from '@/i18n/i18n'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { cn } from '@/lib/utils'
import {
  REQUEST_CAPTURE_SOURCES,
  type RequestCapture,
  type RequestCaptureSource
} from '../../../../shared/requests-types'

const COLUMNS = 'grid-cols-[2rem_minmax(0,1fr)_6.5rem_minmax(0,2fr)_2rem]'
const INPUT =
  'h-8 w-full bg-transparent px-2.5 font-mono text-xs outline-none transition-colors placeholder:font-sans placeholder:text-muted-foreground focus:bg-foreground/[0.05]'
const BLANK: RequestCapture = { variable: '', source: 'json', path: '', enabled: true }

function sourceLabel(source: RequestCaptureSource): string {
  switch (source) {
    case 'json':
      return translate('auto.components.requests.RequestCaptureRows.json', 'JSON path')
    case 'xml':
      return translate('auto.components.requests.RequestCaptureRows.xml', 'XML path')
    case 'header':
      return translate('auto.components.requests.RequestCaptureRows.header', 'Header')
    case 'regex':
      return translate('auto.components.requests.RequestCaptureRows.regex', 'Regex')
  }
}

function pathPlaceholder(source: RequestCaptureSource): string {
  switch (source) {
    case 'json':
      return 'data.items[0].id'
    case 'xml':
      return 'value/id'
    case 'header':
      return 'X-Request-Id'
    case 'regex':
      return '<id>([^<]+)</id>'
  }
}

export function RequestCaptureRows({
  captures,
  onChange
}: {
  captures: readonly RequestCapture[]
  onChange: (captures: RequestCapture[]) => void
}): React.JSX.Element {
  const shown = [...captures, BLANK]
  const update = (index: number, patch: Partial<RequestCapture>): void => {
    const next = shown.map((row, i) => (i === index ? { ...row, ...patch } : row))
    const last = next.at(-1)
    onChange(last && !last.variable && !last.path ? next.slice(0, -1) : next)
  }
  const variableLabel = translate(
    'auto.components.requests.RequestCaptureRows.variable',
    'Variable'
  )
  const pathLabel = translate('auto.components.requests.RequestCaptureRows.path', 'Path')
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs text-muted-foreground">
        {translate(
          'auto.components.requests.RequestCaptureRows.help',
          'After each send, matching values are saved to the active environment, ready for the next request as {{name}}.'
        )}
      </p>
      <div role="table" className="overflow-hidden rounded-md border border-border">
        <div
          role="row"
          className={cn(
            'grid h-7 items-center border-b border-border bg-foreground/[0.03] text-2xs font-medium text-muted-foreground',
            COLUMNS
          )}
        >
          <span role="columnheader" />
          <span role="columnheader" className="px-2.5">
            {variableLabel}
          </span>
          <span
            role="columnheader"
            className="flex h-full items-center border-l border-border px-2.5"
          >
            {translate('auto.components.requests.RequestCaptureRows.from', 'From')}
          </span>
          <span
            role="columnheader"
            className="flex h-full items-center border-l border-border px-2.5"
          >
            {pathLabel}
          </span>
          <span role="columnheader" />
        </div>
        {shown.map((row, index) => {
          const isBlank = index === captures.length
          return (
            <div
              role="row"
              key={index}
              className={cn(
                'group grid items-stretch',
                COLUMNS,
                index > 0 && 'border-t border-border'
              )}
            >
              <div role="cell" className="flex items-center justify-center">
                {isBlank ? null : (
                  <Checkbox
                    checked={row.enabled}
                    onCheckedChange={(checked) => update(index, { enabled: checked === true })}
                    aria-label={translate(
                      'auto.components.requests.RequestKeyValueRows.enable',
                      'Include'
                    )}
                    className="size-3.5"
                  />
                )}
              </div>
              <div role="cell" className="min-w-0">
                <input
                  value={row.variable}
                  placeholder={isBlank ? variableLabel : ''}
                  aria-label={variableLabel}
                  onChange={(event) => update(index, { variable: event.target.value })}
                  className={cn(INPUT, !row.enabled && 'text-muted-foreground line-through')}
                />
              </div>
              <div role="cell" className="min-w-0 border-l border-border">
                <Select
                  value={row.source}
                  onValueChange={(value) =>
                    update(index, { source: value as RequestCaptureSource })
                  }
                >
                  <SelectTrigger
                    size="sm"
                    className="h-8 w-full rounded-none border-0 bg-transparent px-2.5 text-xs shadow-none"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {REQUEST_CAPTURE_SOURCES.map((source) => (
                      <SelectItem key={source} value={source} className="text-xs">
                        {sourceLabel(source)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div role="cell" className="min-w-0 border-l border-border">
                <input
                  value={row.path}
                  placeholder={pathPlaceholder(row.source)}
                  aria-label={pathLabel}
                  onChange={(event) => update(index, { path: event.target.value })}
                  className={INPUT}
                />
              </div>
              <div role="cell" className="flex items-center justify-center">
                {isBlank ? null : (
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    onClick={() => onChange(captures.filter((_, i) => i !== index))}
                    aria-label={translate(
                      'auto.components.requests.RequestCaptureRows.remove',
                      'Remove capture'
                    )}
                    className="text-muted-foreground opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 focus-visible:opacity-100"
                  >
                    <X />
                  </Button>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
