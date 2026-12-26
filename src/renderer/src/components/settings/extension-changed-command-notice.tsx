import type React from 'react'
import { translate } from '@/i18n/i18n'

/** Shows the new command before the user presses Update, which is what approves it. */
export function ExtensionChangedCommandNotice({ command }: { command: string }): React.JSX.Element {
  return (
    <div role="status" className="space-y-1.5 rounded-md border border-border bg-muted/20 p-3">
      <p className="text-xs">
        {translate(
          'auto.components.extensions.command_changed',
          'The update command changed, so it did not run by itself. Check it, then press Update to allow it from now on.'
        )}
      </p>
      <pre className="overflow-x-auto whitespace-pre-wrap break-all font-mono text-xs text-muted-foreground">
        {command}
      </pre>
    </div>
  )
}
