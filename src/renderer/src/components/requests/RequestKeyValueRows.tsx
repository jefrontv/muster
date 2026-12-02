// Toggleable name/value rows for params, headers, form fields and environment variables.
import type React from 'react'
import { X } from 'lucide-react'
import { translate } from '@/i18n/i18n'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'

export type KeyValueRow = { name: string; value: string; enabled: boolean }

type Props = {
  rows: readonly KeyValueRow[]
  onChange: (rows: KeyValueRow[]) => void
  namePlaceholder: string
  valuePlaceholder: string
  /** Environment variables are always on, so they skip the checkbox. */
  toggleable?: boolean
}

const BLANK: KeyValueRow = { name: '', value: '', enabled: true }

const COLUMNS_TOGGLEABLE = 'grid-cols-[2rem_minmax(0,1fr)_minmax(0,2fr)_2rem]'
const COLUMNS_PLAIN = 'grid-cols-[minmax(0,1fr)_minmax(0,2fr)_2rem]'

const CELL_INPUT =
  'h-8 w-full min-w-0 bg-transparent px-2.5 font-mono text-xs text-foreground outline-none transition-colors placeholder:font-sans placeholder:text-muted-foreground focus:bg-foreground/[0.05]'

export function RequestKeyValueRows({
  rows,
  onChange,
  namePlaceholder,
  valuePlaceholder,
  toggleable = true
}: Props): React.JSX.Element {
  // A trailing blank row turns into a real one as soon as something is typed in it.
  const shown = [...rows, BLANK]
  const update = (index: number, patch: Partial<KeyValueRow>): void => {
    const next = shown.map((row, i) => (i === index ? { ...row, ...patch } : row))
    const last = next.at(-1)
    onChange(last && !last.name && !last.value ? next.slice(0, -1) : next)
  }
  const remove = (index: number): void => onChange(rows.filter((_, i) => i !== index))
  const columns = toggleable ? COLUMNS_TOGGLEABLE : COLUMNS_PLAIN

  return (
    <div role="table" className="overflow-hidden rounded-md border border-border">
      <div
        role="row"
        className={cn(
          'grid h-7 items-center border-b border-border bg-foreground/[0.03] text-2xs font-medium text-muted-foreground',
          columns
        )}
      >
        {toggleable ? <span role="columnheader" /> : null}
        <span role="columnheader" className="px-2.5">
          {namePlaceholder}
        </span>
        <span
          role="columnheader"
          className="flex h-full items-center border-l border-border px-2.5"
        >
          {valuePlaceholder}
        </span>
        <span role="columnheader" />
      </div>
      {shown.map((row, index) => {
        const isBlank = index === rows.length
        const off = !isBlank && !row.enabled
        return (
          <div
            role="row"
            key={index}
            className={cn(
              'group grid items-stretch',
              columns,
              index > 0 && 'border-t border-border'
            )}
          >
            {toggleable ? (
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
            ) : null}
            <div role="cell" className="min-w-0">
              <input
                value={row.name}
                placeholder={isBlank ? namePlaceholder : ''}
                aria-label={namePlaceholder}
                onChange={(event) => update(index, { name: event.target.value })}
                className={cn(CELL_INPUT, off && 'text-muted-foreground line-through')}
                spellCheck={false}
              />
            </div>
            <div role="cell" className="min-w-0 border-l border-border">
              <input
                value={row.value}
                placeholder={isBlank ? valuePlaceholder : ''}
                aria-label={valuePlaceholder}
                onChange={(event) => update(index, { value: event.target.value })}
                className={cn(CELL_INPUT, off && 'text-muted-foreground')}
                spellCheck={false}
              />
            </div>
            <div role="cell" className="flex items-center justify-center">
              {isBlank ? null : (
                <Button
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => remove(index)}
                  aria-label={translate(
                    'auto.components.requests.RequestKeyValueRows.remove',
                    'Remove'
                  )}
                  className="text-muted-foreground opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 focus-visible:opacity-100"
                >
                  <X />
                </Button>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}
