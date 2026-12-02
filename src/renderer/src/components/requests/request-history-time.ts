// When a history entry was sent, as a full local time and a short "4 min ago".
const UNITS: readonly [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 24 * 3600_000],
  ['month', 30 * 24 * 3600_000],
  ['day', 24 * 3600_000],
  ['hour', 3600_000],
  ['minute', 60_000]
]

export function formatSentAgo(sentAt: number, now: number, locale?: string): string {
  const elapsed = now - sentAt
  const format = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'short' })
  for (const [unit, size] of UNITS) {
    if (elapsed >= size) {
      return format.format(-Math.floor(elapsed / size), unit)
    }
  }
  return format.format(-Math.max(0, Math.floor(elapsed / 1000)), 'second')
}

export function formatSentAt(sentAt: number, locale?: string): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'medium' }).format(
    sentAt
  )
}
