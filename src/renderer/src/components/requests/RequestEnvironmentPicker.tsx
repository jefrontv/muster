// Picks the project's active environment and edits its {{variables}}.
import type React from 'react'
import { useEffect, useState } from 'react'
import { Plus, SlidersHorizontal } from 'lucide-react'
import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import type { RequestEnvironment } from '../../../../shared/requests-types'
import { RequestKeyValueRows, type KeyValueRow } from './RequestKeyValueRows'

const NONE = '__none__'

type Props = {
  projectId: string | null
  environments: readonly RequestEnvironment[]
  activeId: string | null
  onActiveChange: (id: string | null) => void
}

function toRows(variables: Record<string, string>): KeyValueRow[] {
  return Object.entries(variables).map(([name, value]) => ({ name, value, enabled: true }))
}

function toVariables(rows: readonly KeyValueRow[]): Record<string, string> {
  return Object.fromEntries(
    rows.filter((row) => row.name.trim()).map((row) => [row.name.trim(), row.value])
  )
}

export function RequestEnvironmentPicker({
  projectId,
  environments,
  activeId,
  onActiveChange
}: Props): React.JSX.Element {
  const active = environments.find((environment) => environment.id === activeId) ?? null
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [rows, setRows] = useState<KeyValueRow[]>([])
  const [creating, setCreating] = useState(false)
  const target = creating ? null : active
  useEffect(() => {
    if (open) {
      setName(target?.name ?? '')
      setRows(target ? toRows(target.variables) : [])
    } else {
      setCreating(false)
    }
  }, [open, target])

  const save = async (): Promise<void> => {
    if (!projectId) {
      return
    }
    const result = await window.api.projectToolData.save(projectId, 'request-environments', {
      ...(target ? { id: target.id } : {}),
      projectId,
      name:
        name.trim() ||
        translate('auto.components.requests.RequestEnvironmentPicker.untitled', 'Environment'),
      variables: toVariables(rows)
    })
    if (!result.ok) {
      toast.error(result.message)
      return
    }
    onActiveChange(result.value.id)
    setOpen(false)
  }

  const remove = async (): Promise<void> => {
    if (!projectId || !target) {
      return
    }
    const result = await window.api.projectToolData.delete(
      projectId,
      'request-environments',
      target.id
    )
    if (!result.ok) {
      toast.error(result.message)
      return
    }
    onActiveChange(null)
    setOpen(false)
  }

  return (
    <div className="flex items-center gap-1">
      <Select
        value={active?.id ?? NONE}
        onValueChange={(value) => onActiveChange(value === NONE ? null : value)}
        disabled={!projectId}
      >
        <SelectTrigger
          size="sm"
          className="w-36 text-xs"
          aria-label={translate(
            'auto.components.requests.RequestEnvironmentPicker.label',
            'Environment'
          )}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NONE} className="text-xs">
            {translate('auto.components.requests.RequestEnvironmentPicker.none', 'No environment')}
          </SelectItem>
          {environments.map((environment) => (
            <SelectItem key={environment.id} value={environment.id} className="text-xs">
              {environment.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            size="icon-sm"
            variant="ghost"
            disabled={!projectId}
            aria-label={translate(
              'auto.components.requests.RequestEnvironmentPicker.edit',
              'Edit environment'
            )}
          >
            {active ? <SlidersHorizontal /> : <Plus />}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-[28rem] space-y-3">
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={translate(
              'auto.components.requests.RequestEnvironmentPicker.namePlaceholder',
              'Environment name, e.g. Local'
            )}
            className="h-8 text-sm"
          />
          <p className="text-xs text-muted-foreground">
            {translate(
              'auto.components.requests.RequestEnvironmentPicker.hint',
              'Use a variable in a request by writing its name in double braces.'
            )}
          </p>
          <div className="max-h-64 overflow-y-auto scrollbar-sleek">
            <RequestKeyValueRows
              rows={rows}
              onChange={setRows}
              toggleable={false}
              namePlaceholder={translate(
                'auto.components.requests.RequestEnvironmentPicker.variable',
                'Variable'
              )}
              valuePlaceholder={translate(
                'auto.components.requests.RequestEnvironmentPicker.value',
                'Value'
              )}
            />
          </div>
          <div className="flex items-center justify-end gap-2">
            {target ? (
              <>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-destructive"
                  onClick={() => void remove()}
                >
                  {translate('auto.components.requests.RequestEnvironmentPicker.delete', 'Delete')}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="mr-auto"
                  onClick={() => setCreating(true)}
                >
                  <Plus />
                  {translate(
                    'auto.components.requests.RequestEnvironmentPicker.new',
                    'New environment'
                  )}
                </Button>
              </>
            ) : null}
            <Button size="sm" onClick={() => void save()}>
              {translate('auto.components.requests.RequestEnvironmentPicker.save', 'Save')}
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  )
}
