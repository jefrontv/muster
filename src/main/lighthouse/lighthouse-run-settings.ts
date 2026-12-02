// Lighthouse flags, URL checks, progress phases and readable errors; no Lighthouse import, so it is testable.
import type { LighthouseProgressPhase } from '../../shared/lighthouse-api-types'
import {
  LIGHTHOUSE_CATEGORIES,
  type LighthouseCategory,
  type LighthouseRunOptions
} from '../../shared/lighthouse-types'

export const LIGHTHOUSE_RUN_TIMEOUT_MS = 120_000
const MAX_WAIT_FOR_LOAD_MS = 60_000

/** An http(s) URL, with https:// added when the scheme is missing; null for anything else. */
export function normalizeLighthouseUrl(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed) {
    return null
  }
  if (/^(file|javascript|data|about|chrome|view-source|blob):/i.test(trimmed)) {
    return null
  }
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
  try {
    const url = new URL(withScheme)
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.hostname ? url.href : null
  } catch {
    return null
  }
}

export function lighthouseCategoriesToRun(requested: readonly string[]): LighthouseCategory[] {
  const wanted = LIGHTHOUSE_CATEGORIES.filter((category) => requested.includes(category))
  return wanted.length > 0 ? wanted : [...LIGHTHOUSE_CATEGORIES]
}

export type LighthouseFlags = {
  port: number
  output: ['json', 'html']
  logLevel: 'error'
  onlyCategories: LighthouseCategory[]
  maxWaitForLoad: number
}

/** Mobile uses Lighthouse's default config; desktop passes its desktop config, as PageSpeed does. */
export function lighthouseFlags(options: LighthouseRunOptions, port: number): LighthouseFlags {
  return {
    port,
    output: ['json', 'html'],
    logLevel: 'error',
    onlyCategories: lighthouseCategoriesToRun(options.categories),
    maxWaitForLoad: MAX_WAIT_FOR_LOAD_MS
  }
}

/** Maps Lighthouse's status log to a phase; null keeps the current one. */
export function lighthousePhaseForStatus(message: string): LighthouseProgressPhase | null {
  if (/^Navigating to (?!about:blank)/.test(message)) {
    return 'loading'
  }
  if (/^(Audit phase|Analyzing and running audits|Auditing:)/.test(message)) {
    return 'auditing'
  }
  return null
}

const RUNTIME_ERROR_MESSAGES: Record<string, string> = {
  DNS_FAILURE: 'Could not find that site. Check the URL, or that this computer can reach it.',
  FAILED_DOCUMENT_REQUEST: 'The page could not be loaded. Check the URL and that the site is up.',
  ERRORED_DOCUMENT_REQUEST:
    'The page answered with an error status, so Lighthouse could not test it.',
  CHROME_INTERSTITIAL_ERROR:
    'Chrome showed an error page instead of the site, often a certificate problem.',
  NO_FCP: 'The page never drew anything on screen, so there is nothing to measure.',
  PAGE_HUNG: 'The page stopped responding while Lighthouse was testing it.',
  NOT_HTML: 'That URL is not a web page.'
}

export function lighthouseRuntimeErrorMessage(error: { code?: string; message?: string }): string {
  return (error.code && RUNTIME_ERROR_MESSAGES[error.code]) || error.message || 'Lighthouse failed.'
}

export function lighthouseTimeoutMessage(): string {
  return `Lighthouse stopped after ${LIGHTHOUSE_RUN_TIMEOUT_MS / 60_000} minutes. The page may be too slow or never finish loading.`
}
