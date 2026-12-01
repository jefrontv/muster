// The stopwatch popover: post instantly or on a timer, and whether posting needs a second click.
import { Timer } from 'lucide-react'
import type React from 'react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Switch } from '@/components/ui/switch'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { translate } from '@/i18n/i18n'
import { cn } from '@/lib/utils'
import {
  clampReleaseMinutes,
  COMMENT_DRAFT_RELEASE_MINUTES,
  COMMENT_DRAFT_RELEASE_PRESETS,
  COMMENT_DRAFT_VARIANCE_PRESETS,
  DEFAULT_COMMENT_DRAFT_VARIANCE,
  type CommentDraftReleaseMode
} from '../../../../shared/comment-draft-release'
import type { DraftKind } from '../../../../shared/comment-draft-release'
import { useCommentDraftReleasePrefs } from './use-comment-draft-release-settings'

export function releaseSummary(
  mode: CommentDraftReleaseMode,
  minutes: number,
  kind: DraftKind = 'comment'
): string {
  if (mode === 'fixed') {
    return translate(
      'auto.components.commentDrafts.release.summaryFixed',
      'Timed release: {{value0}} min delay',
      { value0: minutes }
    )
  }
  if (mode === 'stagger') {
    return translate(
      'auto.components.commentDrafts.release.summaryStagger',
      'Timed release: {{value0}} min stagger',
      { value0: minutes }
    )
  }
  return kind === 'task'
    ? translate('auto.components.taskDrafts.release.summaryInstant', 'Creating: instant')
    : translate('auto.components.commentDrafts.release.summaryInstant', 'Posting: instant')
}

function modeDescription(mode: CommentDraftReleaseMode, minutes: number, kind: DraftKind): string {
  if (kind === 'task') {
    return taskModeDescription(mode, minutes)
  }
  if (mode === 'fixed') {
    return translate(
      'auto.components.commentDrafts.release.describeFixed',
      'Each comment posts {{value0}} min after you queue it.',
      { value0: minutes }
    )
  }
  if (mode === 'stagger') {
    return translate(
      'auto.components.commentDrafts.release.describeStagger',
      'Queued comments post one at a time, {{value0}} min apart.',
      { value0: minutes }
    )
  }
  return translate(
    'auto.components.commentDrafts.release.describeInstant',
    'Comments post as soon as you click.'
  )
}

function MinutesField({
  minutes,
  onChange
}: {
  minutes: number
  onChange: (minutes: number) => void
}): React.JSX.Element {
  const [text, setText] = useState<string | null>(null)
  const commit = (): void => {
    const value = Number(text)
    if (text !== null && text.trim() !== '' && Number.isFinite(value)) {
      onChange(clampReleaseMinutes(value))
    }
    setText(null)
  }
  return (
    <Input
      type="number"
      inputMode="numeric"
      min={COMMENT_DRAFT_RELEASE_MINUTES.min}
      max={COMMENT_DRAFT_RELEASE_MINUTES.max}
      value={text ?? String(minutes)}
      aria-label={translate('auto.components.commentDrafts.release.customLabel', 'Custom minutes')}
      onChange={(event) => setText(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          commit()
        }
      }}
      className="h-6 w-12 px-1.5 text-center text-xs tabular-nums"
    />
  )
}

function taskModeDescription(mode: CommentDraftReleaseMode, minutes: number): string {
  if (mode === 'fixed') {
    return translate(
      'auto.components.taskDrafts.release.describeFixed',
      'Each task is created {{value0}} min after you queue it.',
      { value0: minutes }
    )
  }
  if (mode === 'stagger') {
    return translate(
      'auto.components.taskDrafts.release.describeStagger',
      'Queued tasks are created one at a time, {{value0}} min apart.',
      { value0: minutes }
    )
  }
  return translate(
    'auto.components.taskDrafts.release.describeInstant',
    'Tasks are created as soon as you click.'
  )
}

function menuCopy(kind: DraftKind): { title: string; confirm: string; confirmHint: string } {
  return kind === 'task'
    ? {
        title: translate('auto.components.taskDrafts.release.title', 'When you create'),
        confirm: translate('auto.components.taskDrafts.release.confirm', 'Confirm before creating'),
        confirmHint: translate(
          'auto.components.taskDrafts.release.confirmHint',
          'Create needs a second click.'
        )
      }
    : {
        title: translate('auto.components.commentDrafts.release.title', 'When you post'),
        confirm: translate(
          'auto.components.commentDrafts.release.confirm',
          'Confirm before posting'
        ),
        confirmHint: translate(
          'auto.components.commentDrafts.release.confirmHint',
          'Post and reassign need a second click.'
        )
      }
}

export function CommentDraftReleaseMenu({
  kind = 'comment'
}: {
  kind?: DraftKind
}): React.JSX.Element {
  const { release, confirm, setRelease, setConfirm } = useCommentDraftReleasePrefs(kind)
  const copy = menuCopy(kind)
  const timed = release.mode !== 'instant'
  const summary = releaseSummary(release.mode, release.minutes, kind)
  const preset = COMMENT_DRAFT_RELEASE_PRESETS.find((m) => m === release.minutes)

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={summary}
          title={summary}
          className={cn(timed ? 'bg-foreground/[0.1] text-foreground' : 'text-chat-ink-tertiary')}
        >
          <Timer />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 space-y-3 p-3">
        <div className="space-y-2">
          <p className="text-xs font-medium text-foreground">{copy.title}</p>
          <ToggleGroup
            type="single"
            variant="segmented"
            size="sm"
            value={release.mode}
            onValueChange={(value) => {
              if (value) {
                setRelease({ mode: value as CommentDraftReleaseMode })
              }
            }}
          >
            <ToggleGroupItem value="instant" className="flex-1">
              {translate('auto.components.commentDrafts.release.instant', 'Instant')}
            </ToggleGroupItem>
            <ToggleGroupItem value="fixed" className="flex-1">
              {translate('auto.components.commentDrafts.release.modeDelay', 'Delay')}
            </ToggleGroupItem>
            <ToggleGroupItem value="stagger" className="flex-1">
              {translate('auto.components.commentDrafts.release.modeStagger', 'Stagger')}
            </ToggleGroupItem>
          </ToggleGroup>
          <p className="text-xs text-muted-foreground">
            {modeDescription(release.mode, release.minutes, kind)}
            {timed && release.variance > 0
              ? ` ${translate('auto.components.commentDrafts.release.describeVary', 'Each one shifts by up to ± {{value0}} min.', { value0: release.variance })}`
              : null}
          </p>
        </div>

        {timed ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-foreground">
                {release.mode === 'stagger'
                  ? translate(
                      'auto.components.commentDrafts.release.gapMinutes',
                      'Minutes between posts'
                    )
                  : translate('auto.components.commentDrafts.release.delay', 'Minutes to wait')}
              </p>
              <MinutesField
                minutes={release.minutes}
                onChange={(minutes) => setRelease({ minutes })}
              />
            </div>
            <ToggleGroup
              type="single"
              variant="segmented"
              size="sm"
              value={preset === undefined ? '' : String(preset)}
              onValueChange={(value) => {
                if (value) {
                  setRelease({ minutes: Number(value) })
                }
              }}
            >
              {COMMENT_DRAFT_RELEASE_PRESETS.map((minutes) => (
                <ToggleGroupItem
                  key={minutes}
                  value={String(minutes)}
                  className="flex-1 px-0 tabular-nums"
                >
                  {minutes}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <div className="flex items-center gap-3 pt-1">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-foreground">
                  {translate('auto.components.commentDrafts.release.vary', 'Vary the timing')}
                </p>
                <p className="text-xs text-muted-foreground">
                  {translate(
                    'auto.components.commentDrafts.release.varyHint',
                    'Shifts each post a random amount, so they do not land like clockwork.'
                  )}
                </p>
              </div>
              <Switch
                checked={release.variance > 0}
                onCheckedChange={(on) =>
                  setRelease({ variance: on ? DEFAULT_COMMENT_DRAFT_VARIANCE : 0 })
                }
                aria-label={translate(
                  'auto.components.commentDrafts.release.vary',
                  'Vary the timing'
                )}
              />
            </div>
            {release.variance > 0 ? (
              <ToggleGroup
                type="single"
                variant="segmented"
                size="sm"
                aria-label={translate(
                  'auto.components.commentDrafts.release.varyBy',
                  'Vary by up to'
                )}
                value={String(release.variance)}
                onValueChange={(value) => {
                  if (value) {
                    setRelease({ variance: Number(value) })
                  }
                }}
              >
                {COMMENT_DRAFT_VARIANCE_PRESETS.map((minutes) => (
                  <ToggleGroupItem
                    key={minutes}
                    value={String(minutes)}
                    className="flex-1 px-0 tabular-nums"
                  >
                    {translate(
                      'auto.components.commentDrafts.release.varyOption',
                      '± {{value0}} min',
                      {
                        value0: minutes
                      }
                    )}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            ) : null}
          </div>
        ) : null}

        <div className="flex items-center gap-3 border-t border-border pt-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-foreground">{copy.confirm}</p>
            <p className="text-xs text-muted-foreground">{copy.confirmHint}</p>
          </div>
          <Switch
            checked={confirm}
            onCheckedChange={setConfirm}
            aria-label={translate(
              'auto.components.commentDrafts.release.confirm',
              'Confirm before posting'
            )}
          />
        </div>
      </PopoverContent>
    </Popover>
  )
}
