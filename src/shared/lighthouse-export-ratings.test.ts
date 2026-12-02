import { describe, expect, it } from 'vitest'
import {
  formatLighthouseBytes,
  formatLighthouseMetricDelta,
  formatLighthouseMetricValue,
  formatLighthouseScoreDelta,
  lighthouseDeltaDirection,
  lighthouseFallbackTranslate,
  lighthouseMetricRating,
  lighthouseScoreBand,
  lighthouseVisibleMetricIds
} from './lighthouse-export-ratings'
import { groupLighthouseNotes, lighthouseAuthorLabel } from './lighthouse-export-notes'
import { SAMPLE_NOTES, SAMPLE_RUN } from './lighthouse-export-fixture'

describe('lighthouse ratings', () => {
  it('bands scores like Lighthouse', () => {
    expect(lighthouseScoreBand(0.49)).toBe('poor')
    expect(lighthouseScoreBand(0.5)).toBe('average')
    expect(lighthouseScoreBand(0.894)).toBe('average')
    expect(lighthouseScoreBand(0.895)).toBe('good')
    expect(lighthouseScoreBand(1)).toBe('good')
    expect(lighthouseScoreBand(null)).toBe('none')
    expect(lighthouseScoreBand(undefined)).toBe('none')
  })

  it('rates vitals against web.dev thresholds', () => {
    expect(lighthouseMetricRating('lcp', 2500)).toBe('good')
    expect(lighthouseMetricRating('lcp', 2501)).toBe('needs-improvement')
    expect(lighthouseMetricRating('lcp', 4001)).toBe('poor')
    expect(lighthouseMetricRating('cls', 0.1)).toBe('good')
    expect(lighthouseMetricRating('cls', 0.3)).toBe('poor')
    expect(lighthouseMetricRating('tbt', 300)).toBe('needs-improvement')
  })

  it('shows INP only when the run measured it', () => {
    expect(lighthouseVisibleMetricIds(SAMPLE_RUN.metrics!)).toEqual([
      'lcp',
      'cls',
      'tbt',
      'fcp',
      'si'
    ])
    expect(
      lighthouseVisibleMetricIds({ ...SAMPLE_RUN.metrics!, inp: { value: 120, score: 1 } })
    ).toEqual(['lcp', 'cls', 'inp', 'fcp', 'si'])
  })

  it('formats values and deltas', () => {
    expect(formatLighthouseMetricValue('lcp', 4800)).toBe('4.8 s')
    expect(formatLighthouseMetricValue('tbt', 450)).toBe('450 ms')
    expect(formatLighthouseMetricValue('cls', 0.05)).toBe('0.05')
    expect(formatLighthouseMetricDelta('lcp', -400)).toBe('-400 ms')
    expect(formatLighthouseMetricDelta('cls', 0.012)).toBe('+0.012')
    expect(formatLighthouseScoreDelta(-0.08)).toBe('-8')
    expect(formatLighthouseScoreDelta(0.05)).toBe('+5')
    expect(formatLighthouseBytes(1_500_000)).toBe('1.4 MiB')
    expect(formatLighthouseBytes(2048)).toBe('2 KiB')
  })

  it('reads delta direction per kind', () => {
    expect(lighthouseDeltaDirection('score', 0.05)).toBe('better')
    expect(lighthouseDeltaDirection('score', -0.05)).toBe('worse')
    expect(lighthouseDeltaDirection('metric', -400)).toBe('better')
    expect(lighthouseDeltaDirection('metric', 400)).toBe('worse')
    expect(lighthouseDeltaDirection('metric', null)).toBe('same')
  })

  it('interpolates fallbacks', () => {
    expect(lighthouseFallbackTranslate('k', 'Since {{time}}', { time: 'now' })).toBe('Since now')
  })
})

describe('lighthouse notes', () => {
  it('groups one run by target, oldest first', () => {
    const groups = groupLighthouseNotes(SAMPLE_NOTES.toReversed(), 'run-2')
    expect([...groups.keys()].sort()).toEqual([
      'audit:document-title',
      'audit:render-blocking-resources',
      'metric:lcp',
      'run'
    ])
    expect(groups.get('run')?.map((note) => note.id)).toEqual(['note-4'])
  })

  it('labels authors', () => {
    expect(lighthouseAuthorLabel({ kind: 'user' }, lighthouseFallbackTranslate)).toBe('You')
    expect(
      lighthouseAuthorLabel({ kind: 'agent', name: 'Claude' }, lighthouseFallbackTranslate)
    ).toBe('Claude')
    expect(lighthouseAuthorLabel({ kind: 'agent', name: ' ' }, lighthouseFallbackTranslate)).toBe(
      'Agent'
    )
  })
})
