// The items Lighthouse flagged for one audit: resources, elements and their values.
import type React from 'react'
import { translate } from '@/i18n/i18n'
import type {
  LighthouseAuditColumn,
  LighthouseAuditDetail,
  LighthouseAuditItem
} from '../../../../shared/lighthouse-overview-types'

const MONO_TYPES = new Set(['url', 'source-location', 'code'])

function Cell({
  column,
  item
}: {
  column: LighthouseAuditColumn
  item: LighthouseAuditItem
}): React.JSX.Element {
  const value = item.cells[column.key]
  if (column.valueType === 'node') {
    return (
      <div className="min-w-0 space-y-0.5">
        <div className="truncate">{item.nodeLabel ?? (value === null ? '' : String(value))}</div>
        {item.snippet ? (
          <code
            className="block truncate font-mono text-xs text-muted-foreground"
            title={item.snippet}
          >
            {item.snippet}
          </code>
        ) : null}
        {item.selector ? (
          <div
            className="truncate font-mono text-[11px] text-muted-foreground"
            title={item.selector}
          >
            {item.selector}
          </div>
        ) : null}
      </div>
    )
  }
  const text = value === null || value === undefined ? '' : String(value)
  return MONO_TYPES.has(column.valueType) ? (
    <span className="block truncate font-mono text-xs" title={text}>
      {text}
    </span>
  ) : (
    <span className="tabular-nums">{text}</span>
  )
}

export function LighthouseAuditDetailTable({
  detail
}: {
  detail: LighthouseAuditDetail
}): React.JSX.Element | null {
  if (detail.items.length === 0 || detail.columns.length === 0) {
    return null
  }
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full table-fixed text-xs" data-testid="lighthouse-audit-items">
        <thead className="bg-foreground/[0.03] text-muted-foreground">
          <tr>
            {detail.columns.map((column, index) => (
              <th
                key={column.key}
                className={
                  index === 0
                    ? 'w-1/2 px-2 py-1.5 text-left font-medium'
                    : 'px-2 py-1.5 text-left font-medium'
                }
              >
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {detail.items.map((item, row) => (
            <tr key={row} className="border-t border-border align-top">
              {detail.columns.map((column) => (
                <td key={column.key} className="min-w-0 px-2 py-1.5">
                  <Cell column={column} item={item} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {detail.omittedItems > 0 ? (
        <div className="border-t border-border px-2 py-1.5 text-xs text-muted-foreground">
          {translate(
            'auto.components.lighthouse.LighthouseAuditDetailTable.omitted',
            '{{count}} more not shown',
            {
              count: detail.omittedItems
            }
          )}
        </div>
      ) : null}
    </div>
  )
}
