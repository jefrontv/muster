import { writeSync } from 'node:fs'

export const STARTUP_DIAGNOSTICS_ENV = 'ORCA_STARTUP_DIAGNOSTICS'

export type StartupDiagnosticSink = (fd: number, text: string) => unknown

export function writeStartupDiagnosticLine(
  message: string,
  write: StartupDiagnosticSink = writeSync
): void {
  try {
    write(2, message.endsWith('\n') ? message : `${message}\n`)
  } catch {
    console.error(message)
  }
}

export function isStartupDiagnosticsEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env[STARTUP_DIAGNOSTICS_ENV] === '1'
}

export function logStartupDiagnostic(
  event: string,
  details: Record<string, unknown> = {},
  write?: StartupDiagnosticSink
): void {
  const detailText = Object.entries(details)
    .map(([key, value]) => `${key}=${JSON.stringify(value)}`)
    .join(' ')
  writeStartupDiagnosticLine(`[startup] ${event}${detailText ? ` ${detailText}` : ''}`, write)
}

type StartupMilestoneListener = (event: string, atMs: number) => void
const firstMilestoneAt = new Map<string, number>()
const milestoneListeners = new Set<StartupMilestoneListener>()

/** ms since process start of the first time `event` was logged, if it has been. */
export function startupMilestoneAt(event: string): number | undefined {
  return firstMilestoneAt.get(event)
}

export function onStartupMilestone(listener: StartupMilestoneListener): () => void {
  milestoneListeners.add(listener)
  return () => milestoneListeners.delete(listener)
}

// Why: startup benchmarking needs in-process timestamps — harness-side stderr
// arrival times include pipe buffering jitter. `t` is ms since process start.
export function logStartupMilestone(event: string, details: Record<string, unknown> = {}): void {
  const at = performance.now()
  if (!firstMilestoneAt.has(event)) {
    firstMilestoneAt.set(event, at)
  }
  for (const listener of milestoneListeners) {
    try {
      listener(event, at)
    } catch {
      // A listener must never break startup.
    }
  }
  if (isStartupDiagnosticsEnabled()) {
    logStartupDiagnostic(event, { t: Math.round(at), ...details })
  }
}
