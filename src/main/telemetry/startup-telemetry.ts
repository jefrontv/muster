import { durationBucket } from '../../shared/telemetry-measures'
import { onStartupMilestone, startupMilestoneAt } from '../startup/startup-diagnostics'
import { track } from './client'

const READY = 'ready-to-show'
// The window is usable once the page has loaded and the services it waits on are up.
const INTERACTIVE = ['did-finish-load', 'first-window-startup-services-ready'] as const

/** Sends app_startup_timed once, when the first window is shown and usable. */
export function watchStartupTiming(cold: boolean): void {
  let sent = false
  const trySend = (): boolean => {
    const ready = startupMilestoneAt(READY)
    const interactive = INTERACTIVE.map((event) => startupMilestoneAt(event))
    if (sent || ready === undefined || interactive.some((at) => at === undefined)) {
      return sent
    }
    sent = true
    track('app_startup_timed', {
      ready_to_show: durationBucket(ready),
      first_interactive: durationBucket(Math.max(...(interactive as number[]))),
      cold
    })
    return true
  }
  if (trySend()) {
    return
  }
  const stop = onStartupMilestone(() => {
    if (trySend()) {
      stop()
    }
  })
}
