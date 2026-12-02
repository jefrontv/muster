// Toggleable name/value rows for params, headers, form fields and environment variables.
import type React from 'react'
import { X } from 'lucide-react'
import { translate } from '@/i18n/i18n'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'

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

  return (
    <div className="flex flex-col gap-1">
      {shown.map((row, index) => {
        const isBlank = index === rows.length
        return (
          <div key={index} className="flex items-center gap-1.5">
            {toggleable ? (
              <Checkbox
                checked={row.enabled}
                disabled={isBlank}
                onCheckedChange={(checked) => update(index, { enabled: checked === true })}
                aria-label={translate(
                  'auto.components.requests.RequestKeyValueRows.enable',
                  'Include'
                )}
                className={isBlank ? 'invisible' : undefined}
              />
            ) : null}
            <Input
              value={row.name}
              placeholder={namePlaceholder}
              onChange={(event) => update(index, { name: event.target.value })}
              className="h-7 flex-1 font-mono text-xs md:text-xs"
              spellCheck={false}
            />
            <Input
              value={row.value}
              placeholder={valuePlaceholder}
              onChange={(event) => update(index, { value: event.target.value })}
              className="h-7 flex-[2] font-mono text-xs md:text-xs"
              spellCheck={false}
            />
            <Button
              variant="ghost"
              size="icon-xs"
              onClick={() => remove(index)}
              aria-label={translate(
                'auto.components.requests.RequestKeyValueRows.remove',
                'Remove'
              )}
              className={isBlank ? 'invisible' : 'text-muted-foreground'}
            >
              <X />
            </Button>
          </div>
        )
      })}
    </div>
  )
}
