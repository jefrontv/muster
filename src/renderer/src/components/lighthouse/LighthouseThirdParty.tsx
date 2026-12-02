// What each third party costs the page: bytes, main-thread time and blocking time.
import type React from 'react'
import { translate } from '@/i18n/i18n'
import type { LighthouseThirdPartyEntry } from '../../../../shared/lighthouse-overview-types'
import {
  formatLighthouseBytes,
  formatLighthouseMs
} from '../../../../shared/lighthouse-export-ratings'

export function LighthouseThirdParty({
  entries
}: {
  entries: LighthouseThirdPartyEntry[]
}): React.JSX.Element {
  return (
    <table className="w-full text-sm" data-testid="lighthouse-third-party">
      <thead>
        <tr className="text-xs text-muted-foreground">
          <th className="py-1 text-left font-medium">
            {translate('auto.components.lighthouse.LighthouseThirdParty.entity', 'Third party')}
          </th>
          <th className="py-1 text-right font-medium">
            {translate('auto.components.lighthouse.LighthouseThirdParty.transfer', 'Transfer')}
          </th>
          <th className="py-1 text-right font-medium">
            {translate('auto.components.lighthouse.LighthouseThirdParty.mainThread', 'Main thread')}
          </th>
          <th className="py-1 text-right font-medium">
            {translate('auto.components.lighthouse.LighthouseThirdParty.blocking', 'Blocking')}
          </th>
        </tr>
      </thead>
      <tbody>
        {entries.map((entry) => (
          <tr key={entry.entity} className="border-t border-border">
            <td className="max-w-0 truncate py-1.5">{entry.entity}</td>
            <td className="py-1.5 text-right tabular-nums">
              {formatLighthouseBytes(entry.transferBytes)}
            </td>
            <td className="py-1.5 text-right tabular-nums">
              {formatLighthouseMs(entry.mainThreadMs)}
            </td>
            <td className="py-1.5 text-right tabular-nums">
              {formatLighthouseMs(entry.blockingMs)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
