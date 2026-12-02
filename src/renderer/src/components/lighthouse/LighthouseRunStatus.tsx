// A run in progress (phase, elapsed time, Cancel) or a failed run (the error, Retry).
import type React from 'react'
import { useEffect, useState } from 'react'
import { AlertTriangle, LoaderCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { translate } from '@/i18n/i18n'
import type { LighthouseProgressEvent } from '../../../../shared/lighthouse-api-types'
import type { LighthouseRunRecord } from '../../../../shared/lighthouse-types'

function useElapsedSeconds(since: number): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [])
  return Math.max(0, Math.floor((now - since) / 1000))
}

function Running({
  run,
  progress,
  onCancel
}: {
  run: LighthouseRunRecord
  progress: LighthouseProgressEvent | null
  onCancel: () => void
}): React.JSX.Element {
  const elapsed = useElapsedSeconds(run.startedAt)
  return (
    <div className="flex flex-col items-center gap-3 text-center" data-testid="lighthouse-running">
      <LoaderCircle className="size-6 animate-spin text-muted-foreground" />
      <div className="space-y-1">
        <h2 className="text-sm font-medium">
          {translate(
            'auto.components.lighthouse.LighthouseRunStatus.running',
            'Running Lighthouse'
          )}
        </h2>
        <p className="max-w-md truncate text-xs text-muted-foreground">{run.url}</p>
      </div>
      <p className="text-xs text-muted-foreground" aria-live="polite">
        {progress?.message ??
          translate(
            'auto.components.lighthouse.LighthouseRunStatus.starting',
            'Starting the browser'
          )}
        {' · '}
        <span className="tabular-nums">
          {translate('auto.components.lighthouse.LighthouseRunStatus.elapsed', '{{seconds}} s', {
            seconds: elapsed
          })}
        </span>
      </p>
      <p className="text-[11px] text-muted-foreground">
        {translate(
          'auto.components.lighthouse.LighthouseRunStatus.duration',
          'A test usually takes 20 to 60 seconds.'
        )}
      </p>
      <Button size="sm" variant="outline" onClick={onCancel}>
        {translate('auto.components.lighthouse.LighthouseRunStatus.cancel', 'Cancel')}
      </Button>
    </div>
  )
}

function Failed({
  run,
  onRetry,
  onNewTest
}: {
  run: LighthouseRunRecord
  onRetry: () => void
  onNewTest: () => void
}): React.JSX.Element {
  return (
    <div
      className="flex max-w-md flex-col items-center gap-3 text-center"
      data-testid="lighthouse-failed"
    >
      <AlertTriangle className="size-6 text-status-danger" />
      <div className="space-y-1">
        <h2 className="text-sm font-medium">
          {translate(
            'auto.components.lighthouse.LighthouseRunStatus.failed',
            'The test did not finish'
          )}
        </h2>
        <p className="truncate text-xs text-muted-foreground">{run.url}</p>
      </div>
      {run.error ? (
        <p className="w-full rounded-lg border border-status-danger-border bg-status-danger-background px-3 py-2 text-left font-mono text-xs break-words text-status-danger">
          {run.error}
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button size="sm" onClick={onRetry}>
          {translate('auto.components.lighthouse.LighthouseRunStatus.retry', 'Retry')}
        </Button>
        <Button size="sm" variant="ghost" onClick={onNewTest}>
          {translate('auto.components.lighthouse.LighthouseRunStatus.edit', 'Change settings')}
        </Button>
      </div>
    </div>
  )
}

export function LighthouseRunStatus({
  run,
  progress,
  onCancel,
  onRetry,
  onNewTest
}: {
  run: LighthouseRunRecord
  progress: LighthouseProgressEvent | null
  onCancel: () => void
  onRetry: () => void
  onNewTest: () => void
}): React.JSX.Element {
  return (
    <div className="flex h-full items-center justify-center p-6">
      {run.status === 'failed' ? (
        <Failed run={run} onRetry={onRetry} onNewTest={onNewTest} />
      ) : (
        <Running run={run} progress={progress} onCancel={onCancel} />
      )}
    </div>
  )
}
