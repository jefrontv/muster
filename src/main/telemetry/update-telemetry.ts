import { readFileSync, writeFileSync } from 'node:fs'
import { track } from './client'

const SEMVER = /^\d{1,4}\.\d{1,4}\.\d{1,4}(?:-[0-9A-Za-z.]{1,24})?$/

export type UpdateCheckOutcome = 'available' | 'not_available' | 'error'

export function trackUpdateCheckResult(result: UpdateCheckOutcome, userInitiated: boolean): void {
  track('update_check_result', { result, user_initiated: userInitiated })
}

function readLastVersion(filePath: string): string | null {
  try {
    const parsed = JSON.parse(readFileSync(filePath, 'utf8')) as { version?: unknown }
    return typeof parsed.version === 'string' && SEMVER.test(parsed.version) ? parsed.version : null
  } catch {
    return null
  }
}

/**
 * Reports the version this launch replaced; the What's New record lags until dismissal, so it has
 * its own file. True on the first launch after an install or an update.
 */
export function trackUpdateInstalled(filePath: string | null, currentVersion: string): boolean {
  if (!filePath) {
    return false
  }
  const previous = readLastVersion(filePath)
  if (previous === currentVersion) {
    return false
  }
  if (previous) {
    track('update_installed', { from_version: previous, result: 'ok' })
  }
  try {
    writeFileSync(filePath, `${JSON.stringify({ version: currentVersion })}\n`)
  } catch {
    // Read-only profile: the next launch reports the same transition again.
  }
  return true
}
