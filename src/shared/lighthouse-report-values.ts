// Turns Lighthouse table values into short display text.
import { lhrNode, lhrNumber } from './lighthouse-report-json'

export function formatLighthouseBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${Math.round(bytes)} B`
  }
  if (bytes < 1024 * 1024) {
    return `${Math.round(bytes / 1024).toLocaleString('en-US')} KiB`
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`
}

export function formatLighthouseMs(ms: number): string {
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms).toLocaleString('en-US')} ms`
}

function roundTo(value: number, granularity: number | undefined): string {
  const step = granularity && granularity > 0 ? granularity : 0.001
  const decimals = Math.max(0, Math.ceil(-Math.log10(step)))
  return (Math.round(value / step) * step).toFixed(decimals)
}

function objectText(value: Record<string, unknown>): string | null {
  const node = lhrNode(value)
  if (node) {
    return node.nodeLabel || node.selector || node.snippet || null
  }
  if (value.type === 'source-location' && typeof value.url === 'string') {
    const line = lhrNumber(value.line)
    return line === undefined ? value.url : `${value.url}:${line + 1}`
  }
  for (const key of ['text', 'value', 'url'] as const) {
    const inner = value[key]
    if (typeof inner === 'string' || typeof inner === 'number') {
      return String(inner)
    }
  }
  return null
}

/** One table cell as text; null when Lighthouse left it empty. */
export function lighthouseCellText(
  value: unknown,
  valueType: string | undefined,
  granularity?: number
): string | null {
  if (value === null || value === undefined || value === '') {
    return null
  }
  if (typeof value === 'boolean') {
    return value ? 'Yes' : 'No'
  }
  if (typeof value === 'number') {
    switch (valueType) {
      case 'bytes':
        return formatLighthouseBytes(value)
      case 'ms':
      case 'timespanMs':
        return formatLighthouseMs(value)
      default:
        return roundTo(value, granularity)
    }
  }
  if (typeof value === 'string') {
    return value
  }
  if (typeof value === 'object' && !Array.isArray(value)) {
    const record = value as Record<string, unknown>
    const inner = lhrNumber(record.value)
    if (record.type === 'numeric' && inner !== undefined) {
      return roundTo(inner, lhrNumber(record.granularity) ?? granularity)
    }
    return objectText(record)
  }
  return null
}

/** Host and last path segment, for short sentences; null for inline code and other non-URLs. */
export function lighthouseShortUrl(url: string): string | null {
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null
    }
    const segments = parsed.pathname.split('/').filter(Boolean)
    const last = segments.at(-1)
    if (!last) {
      return parsed.hostname
    }
    return segments.length === 1 ? `${parsed.hostname}/${last}` : `${parsed.hostname}/…/${last}`
  } catch {
    return null
  }
}
export function lighthouseItemShortUrl(item: Record<string, unknown> | undefined): string | null {
  return typeof item?.url === 'string' ? lighthouseShortUrl(item.url) : null
}
