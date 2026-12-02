// Pure helpers for picking, ordering and naming Lighthouse runs in the tab.
import type { LighthouseRunRecord } from '../../../../shared/lighthouse-types'

/** A URL Lighthouse can load, with https:// assumed when the scheme is missing; null otherwise. */
export function normalizeLighthouseUrl(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed) {
    return null
  }
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`)
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.hostname ? url.href : null
  } catch {
    return null
  }
}

/** Compares URLs the way a person would: scheme and host case, and a trailing slash, do not matter. */
export function lighthouseUrlKey(raw: string): string {
  const normalized = normalizeLighthouseUrl(raw) ?? raw.trim()
  return normalized.replace(/\/+$/, '').replace(/#.*$/, '')
}

export function sortRunsNewestFirst(runs: readonly LighthouseRunRecord[]): LighthouseRunRecord[] {
  return [...runs].sort((a, b) => b.startedAt - a.startedAt)
}

export function runsForUrl(
  runs: readonly LighthouseRunRecord[],
  url: string | undefined
): LighthouseRunRecord[] {
  if (!url) {
    return sortRunsNewestFirst(runs)
  }
  const key = lighthouseUrlKey(url)
  return sortRunsNewestFirst(runs.filter((run) => lighthouseUrlKey(run.url) === key))
}

export function lighthouseRunHost(url: string): string {
  try {
    return new URL(url).host
  } catch {
    return url
  }
}

const pad = (value: number): string => String(value).padStart(2, '0')

/** e.g. example.com-mobile-2026-12-02-0901.html, safe on every platform. */
export function lighthouseExportFileName(run: LighthouseRunRecord, extension: string): string {
  const at = new Date(run.finishedAt ?? run.startedAt)
  const stamp = `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}-${pad(at.getHours())}${pad(at.getMinutes())}`
  const host = lighthouseRunHost(run.url).replace(/[^\w.-]+/g, '_')
  return `${host}-${run.device}-${stamp}.${extension}`
}
