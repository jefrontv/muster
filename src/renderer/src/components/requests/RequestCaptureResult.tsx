// What the last send's captures set, shown above the response.
import type React from 'react'
import { CircleAlert, Variable } from 'lucide-react'
import { translate } from '@/i18n/i18n'
import type { CaptureOutcome } from '../../../../shared/request-captures'
import { SECRET_VARIABLE_MASK } from '../../../../shared/request-secret-variables'

export function RequestCaptureResult({
  outcomes,
  secretNames,
  environmentName
}: {
  outcomes: readonly CaptureOutcome[]
  secretNames: ReadonlySet<string>
  environmentName: string | null
}): React.JSX.Element | null {
  if (outcomes.length === 0) {
    return null
  }
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-border bg-foreground/[0.03] px-2.5 py-1.5 text-xs">
      <span className="text-muted-foreground">
        {environmentName
          ? translate('auto.components.requests.RequestCaptureResult.saved', 'Set in {{value0}}:', {
              value0: environmentName
            })
          : translate(
              'auto.components.requests.RequestCaptureResult.noEnvironment',
              'Pick an environment to keep these:'
            )}
      </span>
      {outcomes.map((outcome) =>
        'value' in outcome ? (
          <span key={outcome.variable} className="flex min-w-0 items-center gap-1 font-mono">
            <Variable className="size-3.5 shrink-0 text-status-success" aria-hidden />
            <span
              className="max-w-80 truncate"
              title={secretNames.has(outcome.variable) ? undefined : outcome.value}
            >
              {outcome.variable} ={' '}
              {secretNames.has(outcome.variable) ? SECRET_VARIABLE_MASK : outcome.value}
            </span>
          </span>
        ) : (
          <span
            key={outcome.variable}
            className="flex items-center gap-1 font-mono text-status-attention"
          >
            <CircleAlert className="size-3.5 shrink-0" aria-hidden />
            {outcome.variable}: {outcome.error}
          </span>
        )
      )}
    </div>
  )
}
