import { GitBranch, Lock, Server } from 'lucide-react'
import type React from 'react'
import type { SiteSummary } from '../../../../shared/site-types'
import { translate } from '@/i18n/i18n'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import { siteLocalStackBadge } from './site-local-stack-labels'
import { formatSitePathForRow } from './site-path-display'

type SiteRowProps = {
  summary: SiteSummary
  selected: boolean
  /** Watched roots, so the row can drop the prefix every sibling repeats. */
  roots: readonly string[]
  onSelect: (siteId: string) => void
}

export function SiteRow({ summary, selected, roots, onSelect }: SiteRowProps): React.JSX.Element {
  const { site, branch, resolvedEnvironment } = summary
  const environmentCount = Object.keys(site.environments).length
  const location = formatSitePathForRow(site.path, roots)
  const lockedCount = Object.keys(summary.locks ?? {}).length

  return (
    <button
      type="button"
      onClick={() => onSelect(site.id)}
      aria-current={selected ? 'true' : undefined}
      data-current={selected ? 'true' : undefined}
      className={cn(
        'flex w-full flex-col gap-0.5 rounded-md px-3 py-2 text-left transition-colors',
        selected ? 'bg-accent' : 'hover:bg-accent'
      )}
    >
      <div className="flex min-w-0 items-center gap-2">
        {/* Why the location sits inline and dimmed: for the common case it is empty, and the name
            must not shift down a line just because a sibling happens to be nested. */}
        <span className="truncate text-sm font-medium">
          {location.length > 0 ? (
            <span className="font-normal text-muted-foreground">{location}</span>
          ) : null}
          {site.displayName}
        </span>
        {lockedCount > 0 ? (
          <Badge
            variant="outline"
            className="shrink-0 gap-1 border-status-danger-border bg-status-danger-background text-status-danger"
          >
            <Lock className="size-3" aria-hidden />
            {translate('auto.components.sites.SiteRow.locked', 'SSH locked')}
          </Badge>
        ) : null}
        {siteLocalStackBadge(site.localStack) ? (
          <Badge variant="secondary" className="shrink-0">
            {siteLocalStackBadge(site.localStack)}
          </Badge>
        ) : null}
      </div>
      <div className="flex min-w-0 items-center gap-3 text-xs text-muted-foreground">
        {branch ? (
          <span className="flex min-w-0 items-center gap-1">
            <GitBranch className="size-3 shrink-0" />
            <span className="truncate font-mono">{branch}</span>
          </span>
        ) : null}
        <span className="flex min-w-0 items-center gap-1">
          <Server className="size-3 shrink-0" />
          <span className="truncate">
            {resolvedEnvironment.environment ??
              translate('auto.components.sites.SiteRow.noEnvironment', 'No environment')}
          </span>
        </span>
        {environmentCount > 1 ? (
          // Right-aligned so env counts line up into a scannable column across rows.
          <span className="ml-auto shrink-0 pl-2 tabular-nums">
            {translate('auto.components.sites.SiteRow.environmentCount', '{{count}} envs', {
              count: environmentCount
            })}
          </span>
        ) : null}
      </div>
    </button>
  )
}
