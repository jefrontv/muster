import { track } from '@/lib/telemetry'
import { cloneProviderOf } from '../../../../shared/git-clone-provider'
import { classifyFailure, durationBucket } from '../../../../shared/telemetry-measures'
import type { SetupRunStepId, SiteSetupSource } from './site-setup-choices'

function entryOf(source: SiteSetupSource): 'deep_link' | 'wizard' {
  return source.kind === 'link' ? 'deep_link' : 'wizard'
}

function cloneUrlOf(source: SiteSetupSource): string | null {
  if (source.kind === 'repo') {
    return source.repo.cloneUrl
  }
  return source.kind === 'link' && source.target.kind === 'clone' ? source.target.cloneUrl : null
}

export function trackSiteSetupStarted(source: SiteSetupSource): void {
  track('site_setup_started', { entry: entryOf(source) })
}

export function trackSiteSetupStep(
  step: SetupRunStepId,
  startedAt: number,
  outcome: { state: string } | { error: unknown }
): void {
  const duration = durationBucket(Date.now() - startedAt)
  if ('error' in outcome) {
    track('site_setup_step', {
      step,
      result: 'failed',
      failure_class: classifyFailure(outcome.error),
      duration
    })
    return
  }
  track('site_setup_step', { step, result: outcome.state === 'done' ? 'ok' : 'skipped', duration })
}

/** One per run attempt: a retry that succeeds after a failure reports again. */
export function trackSiteSetupFinished(source: SiteSetupSource, error?: unknown): void {
  const failureClass = error === undefined ? null : classifyFailure(error)
  track('site_setup_finished', {
    result: failureClass === null ? 'ok' : failureClass === 'cancelled' ? 'cancelled' : 'failed',
    clone_provider: cloneProviderOf(cloneUrlOf(source))
  })
}

/** Adding a site by hand outside the setup dialog is one step, so it starts and finishes at once. */
export function trackManualSiteSetup(ok: boolean): void {
  track('site_setup_started', { entry: 'manual' })
  track('site_setup_finished', { result: ok ? 'ok' : 'failed', clone_provider: 'none' })
}
