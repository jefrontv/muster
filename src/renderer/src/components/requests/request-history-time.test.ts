import { describe, expect, it } from 'vitest'
import { formatSentAgo, formatSentAt } from './request-history-time'

describe('request history time', () => {
  const now = Date.UTC(2026, 11, 2, 6, 0, 0)

  it('picks the largest whole unit', () => {
    expect(formatSentAgo(now - 4 * 60_000, now, 'en')).toBe('4 min. ago')
    expect(formatSentAgo(now - 3 * 3600_000, now, 'en')).toBe('3 hr. ago')
    expect(formatSentAgo(now - 26 * 3600_000, now, 'en')).toBe('yesterday')
    expect(formatSentAgo(now - 5_000, now, 'en')).toBe('5 sec. ago')
  })

  it('formats the full local time', () => {
    expect(formatSentAt(now, 'en')).toMatch(/2026/)
  })
})
