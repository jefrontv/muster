// A finished run: header, summary, scores, vitals, comparison, insights, LCP, third parties, notes and audits.
import type React from 'react'
import { AlertTriangle } from 'lucide-react'
import { translate } from '@/i18n/i18n'
import type { LighthouseOverview as Overview } from '../../../../shared/lighthouse-overview-types'
import type { LighthouseSummary as Summary } from '../../../../shared/lighthouse-types'
import { formatLighthouseNoteTime } from './lighthouse-notes-context'
import { LighthouseAuditList, lighthouseCategoryAnchorId } from './LighthouseAuditList'
import { LighthouseComparison } from './LighthouseComparison'
import { LighthouseInsights } from './LighthouseInsights'
import { LighthouseLcpBreakdown } from './LighthouseLcpBreakdown'
import { LighthouseNotes } from './LighthouseNotes'
import { LighthouseScoreGauges } from './LighthouseScoreGauges'
import { LighthouseSection } from './LighthouseSection'
import { LighthouseSummary } from './LighthouseSummary'
import { LighthouseThirdParty } from './LighthouseThirdParty'
import { LighthouseVitals } from './LighthouseVitals'

export function LighthouseOverview({
  projectId,
  overview,
  summary,
  onOpenRun
}: {
  projectId: string
  overview: Overview
  summary: Summary | null
  onOpenRun: (runId: string) => void
}): React.JSX.Element {
  const { run } = overview
  return (
    <div className="mx-auto max-w-[920px] space-y-8 px-6 py-6" data-testid="lighthouse-overview">
      <header className="space-y-1">
        <h1 className="truncate text-lg font-semibold" title={overview.finalUrl || run.url}>
          {run.name || overview.finalUrl || run.url}
        </h1>
        {run.name ? (
          <p className="truncate text-sm text-muted-foreground">{overview.finalUrl || run.url}</p>
        ) : null}
        <p className="text-xs text-muted-foreground">
          {run.device === 'mobile'
            ? translate('auto.components.lighthouse.labels.mobile', 'Mobile')
            : translate('auto.components.lighthouse.labels.desktop', 'Desktop')}
          {' · '}
          {formatLighthouseNoteTime(run.finishedAt ?? run.startedAt)}
          {' · '}
          Lighthouse {overview.lighthouseVersion}
        </p>
        {run.browser === 'electron' ? (
          <div
            className="mt-3 flex items-start gap-2 rounded-lg border border-status-attention-border bg-status-attention-background px-3 py-2 text-sm text-status-attention-ink"
            data-testid="lighthouse-electron-warning"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            {translate(
              'auto.components.lighthouse.labels.electronWarning',
              'Chrome was not found, so this ran in a hidden Muster window. Scores may differ from PageSpeed Insights.'
            )}
          </div>
        ) : null}
        {overview.warnings.map((warning) => (
          <p key={warning} className="text-xs text-status-attention">
            {warning}
          </p>
        ))}
      </header>

      <LighthouseSummary projectId={projectId} runId={run.id} summary={summary} />

      <LighthouseSection title={translate('auto.components.lighthouse.labels.scores', 'Scores')}>
        <LighthouseScoreGauges
          run={run}
          onSelectCategory={(category) =>
            document
              .getElementById(lighthouseCategoryAnchorId(category))
              ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
          }
        />
      </LighthouseSection>

      {run.metrics ? (
        <LighthouseSection
          title={translate('auto.components.lighthouse.labels.vitals', 'Core Web Vitals')}
        >
          <LighthouseVitals metrics={run.metrics} comparison={overview.comparison} />
        </LighthouseSection>
      ) : null}

      {overview.comparison ? (
        <LighthouseSection
          title={translate(
            'auto.components.lighthouse.labels.comparison',
            'Compared with the last run'
          )}
        >
          <LighthouseComparison overview={overview} onOpenRun={onOpenRun} />
        </LighthouseSection>
      ) : null}

      <LighthouseSection
        title={translate('auto.components.lighthouse.labels.insights', 'Insights')}
      >
        <LighthouseInsights insights={overview.insights} audits={overview.audits} />
      </LighthouseSection>

      {overview.lcp ? (
        <LighthouseSection
          title={translate(
            'auto.components.lighthouse.LighthouseOverview.lcp',
            'Largest Contentful Paint breakdown'
          )}
        >
          <LighthouseLcpBreakdown lcp={overview.lcp} />
        </LighthouseSection>
      ) : null}

      {overview.thirdParty.length > 0 ? (
        <LighthouseSection
          title={translate(
            'auto.components.lighthouse.LighthouseOverview.thirdParty',
            'Third-party cost'
          )}
        >
          <LighthouseThirdParty entries={overview.thirdParty} />
        </LighthouseSection>
      ) : null}

      <LighthouseSection
        title={translate(
          'auto.components.lighthouse.LighthouseOverview.runNotes',
          'Notes on this run'
        )}
      >
        <LighthouseNotes target={{ kind: 'run' }} />
      </LighthouseSection>

      <LighthouseSection
        title={translate('auto.components.lighthouse.LighthouseOverview.audits', 'All audits')}
      >
        <LighthouseAuditList run={run} audits={overview.audits} />
      </LighthouseSection>
    </div>
  )
}
