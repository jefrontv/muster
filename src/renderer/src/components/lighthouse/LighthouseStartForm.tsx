// A new test: URL, device and categories, plus recent runs in this project to reopen.
import type React from 'react'
import { useId, useState } from 'react'
import { Gauge } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { SECTION_LABEL } from '@/components/ui/section-label-classes'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { translate } from '@/i18n/i18n'
import type {
  LighthouseCategory,
  LighthouseDevice,
  LighthouseRunOptions,
  LighthouseRunRecord
} from '../../../../shared/lighthouse-types'
import { LIGHTHOUSE_CATEGORIES } from '../../../../shared/lighthouse-types'
import { lighthouseCategoryLabel } from '../../../../shared/lighthouse-export-ratings'
import { formatLighthouseNoteTime } from './lighthouse-notes-context'
import { normalizeLighthouseUrl } from './lighthouse-runs'

const RECENT_LIMIT = 8

export function LighthouseStartForm({
  initialUrl,
  initialOptions,
  recentRuns,
  onStart,
  onOpenRun
}: {
  initialUrl: string
  initialOptions?: Pick<LighthouseRunOptions, 'device' | 'categories'>
  recentRuns: LighthouseRunRecord[]
  /** Resolves false when the run could not start. */
  onStart: (options: LighthouseRunOptions) => Promise<boolean>
  onOpenRun: (run: LighthouseRunRecord) => void
}): React.JSX.Element {
  const urlId = useId()
  const [url, setUrl] = useState(initialUrl)
  const [device, setDevice] = useState<LighthouseDevice>(initialOptions?.device ?? 'mobile')
  const [categories, setCategories] = useState<LighthouseCategory[]>(
    initialOptions?.categories ?? [...LIGHTHOUSE_CATEGORIES]
  )
  const [touched, setTouched] = useState(false)
  const [starting, setStarting] = useState(false)
  const normalized = normalizeLighthouseUrl(url)
  const invalid = touched && !normalized

  const submit = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault()
    setTouched(true)
    if (!normalized || categories.length === 0 || starting) {
      return
    }
    setStarting(true)
    const ok = await onStart({ url: normalized, device, categories })
    if (!ok) {
      setStarting(false)
    }
  }

  return (
    <div
      className="mx-auto w-full max-w-[560px] space-y-8 px-6 py-10"
      data-testid="lighthouse-start"
    >
      <form className="space-y-5" onSubmit={(event) => void submit(event)}>
        <div className="flex items-center gap-2">
          <Gauge className="size-5 text-muted-foreground" />
          <h1 className="text-base font-semibold">
            {translate(
              'auto.components.lighthouse.LighthouseStartForm.title',
              'New Lighthouse test'
            )}
          </h1>
        </div>
        <div className="space-y-2">
          <Label htmlFor={urlId}>
            {translate('auto.components.lighthouse.LighthouseStartForm.url', 'URL')}
          </Label>
          <Input
            id={urlId}
            autoFocus
            value={url}
            placeholder="https://example.com"
            aria-invalid={invalid || undefined}
            onChange={(event) => setUrl(event.target.value)}
            onBlur={() => setTouched(url.trim().length > 0)}
          />
          {invalid ? (
            <p className="text-xs text-status-danger">
              {translate(
                'auto.components.lighthouse.LighthouseStartForm.invalidUrl',
                'Enter an http or https address.'
              )}
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">
              {translate(
                'auto.components.lighthouse.LighthouseStartForm.urlHint',
                'Runs on this computer, so the address must be reachable from here.'
              )}
            </p>
          )}
        </div>
        <div className="space-y-2">
          <Label>
            {translate('auto.components.lighthouse.LighthouseStartForm.device', 'Device')}
          </Label>
          <ToggleGroup
            type="single"
            variant="segmented"
            size="sm"
            className="w-56"
            value={device}
            onValueChange={(value) => {
              if (value === 'mobile' || value === 'desktop') {
                setDevice(value)
              }
            }}
          >
            <ToggleGroupItem value="mobile">
              {translate('auto.components.lighthouse.labels.mobile', 'Mobile')}
            </ToggleGroupItem>
            <ToggleGroupItem value="desktop">
              {translate('auto.components.lighthouse.labels.desktop', 'Desktop')}
            </ToggleGroupItem>
          </ToggleGroup>
        </div>
        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm font-medium">
            {translate('auto.components.lighthouse.LighthouseStartForm.categories', 'Categories')}
          </legend>
          <div className="grid grid-cols-2 gap-2">
            {LIGHTHOUSE_CATEGORIES.map((category) => (
              <label key={category} className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={categories.includes(category)}
                  onCheckedChange={(checked) =>
                    setCategories((current) =>
                      checked === true
                        ? LIGHTHOUSE_CATEGORIES.filter((c) => c === category || current.includes(c))
                        : current.filter((c) => c !== category)
                    )
                  }
                />
                {lighthouseCategoryLabel(category, translate)}
              </label>
            ))}
          </div>
        </fieldset>
        <Button type="submit" disabled={starting || categories.length === 0 || !url.trim()}>
          {starting
            ? translate('auto.components.lighthouse.LighthouseStartForm.starting', 'Starting…')
            : translate('auto.components.lighthouse.LighthouseStartForm.run', 'Run test')}
        </Button>
      </form>
      {recentRuns.length > 0 ? (
        <div className="space-y-2">
          <h2 className={SECTION_LABEL}>
            {translate('auto.components.lighthouse.LighthouseStartForm.recent', 'Recent tests')}
          </h2>
          <ul>
            {recentRuns.slice(0, RECENT_LIMIT).map((run) => (
              <li key={run.id}>
                <button
                  type="button"
                  onClick={() => onOpenRun(run)}
                  className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-accent"
                >
                  <span className="min-w-0 flex-1 truncate">{run.url}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {formatLighthouseNoteTime(run.startedAt)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}
