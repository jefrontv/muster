// Picks the project's active environment and edits its {{variables}}.
import type React from 'react'
import { useEffect, useState } from 'react'
import { Plus, SlidersHorizontal } from 'lucide-react'
import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { Button } from '@/components/ui/button'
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
import { RequestVariablesContext } from './request-variables-context'

const NONE = '__none__'

type Props = {
  projectId: string | null
  environments: readonly RequestEnvironment[]
  activeId: string | null
  onActiveChange: (id: string | null) => void
}

function toRows(environment: RequestEnvironment): KeyValueRow[] {
  const secrets = new Set(environment.secretNames ?? [])
  return Object.entries(environment.variables).map(([name, value]) => ({
    name,
    value,
    enabled: true,
    secret: secrets.has(name)
  }))
}

function toSecretNames(rows: readonly KeyValueRow[]): string[] {
  return [
    ...new Set(rows.filter((row) => row.secret && row.name.trim()).map((row) => row.name.trim()))
  ]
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
      setRows(target ? toRows(target) : [])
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
      variables: toVariables(rows),
      secretNames: toSecretNames(rows)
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
        <PopoverContent align="end" className="flex w-[30rem] flex-col p-0">
          <div className="flex flex-col gap-1 px-3 pt-3 pb-2">
            <input
              autoFocus
              value={name}
              onChange={(event) => setName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  void save()
                }
              }}
              placeholder={translate(
                'auto.components.requests.RequestEnvironmentPicker.namePlaceholder',
                'Environment name, e.g. Local'
              )}
              aria-label={translate(
                'auto.components.requests.RequestEnvironmentPicker.label',
                'Environment'
              )}
              className="h-7 w-full min-w-0 bg-transparent text-sm font-medium text-foreground outline-none placeholder:font-normal placeholder:text-muted-foreground"
              spellCheck={false}
            />
            <p className="text-xs text-muted-foreground">
              {translate(
                'auto.components.requests.RequestEnvironmentPicker.hint',
                'Requests fill in a variable wherever they use {{value0}}.',
                { value0: '{{name}}' }
              )}
            </p>
          </div>
          <div className="max-h-64 overflow-y-auto px-3 pb-3 scrollbar-sleek">
            <RequestVariablesContext.Provider value={null}>
              <RequestKeyValueRows
                rows={rows}
                onChange={setRows}
                toggleable={false}
                secretToggle
                namePlaceholder={translate(
                  'auto.components.requests.RequestEnvironmentPicker.variable',
                  'Variable'
                )}
                valuePlaceholder={translate(
                  'auto.components.requests.RequestEnvironmentPicker.value',
                  'Value'
                )}
              />
            </RequestVariablesContext.Provider>
          </div>
          <div className="flex items-center gap-1 border-t border-border px-3 py-2">
            {target ? (
              <>
                <Button size="xs" variant="ghost" onClick={() => setCreating(true)}>
                  <Plus />
                  {translate(
                    'auto.components.requests.RequestEnvironmentPicker.new',
                    'New environment'
                  )}
                </Button>
                <Button
                  size="xs"
                  variant="ghost"
                  className="text-destructive"
                  onClick={() => void remove()}
                >
                  {translate('auto.components.requests.RequestEnvironmentPicker.delete', 'Delete')}
                </Button>
              </>
            ) : null}
            <Button size="xs" variant="ghost" className="ml-auto" onClick={() => setOpen(false)}>
              {translate('auto.components.requests.RequestEnvironmentPicker.cancel', 'Cancel')}
            </Button>
            <Button size="xs" onClick={() => void save()}>
              {translate('auto.components.requests.RequestEnvironmentPicker.save', 'Save')}
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  )
}
