// Main-process telemetry: one `track()` entry that every event (main + IPC) funnels through,
// feeding a batched HTTP transport to muster.tools. The ordering inside `track()` — shutdown gate,
// burst cap, consent, validator, enqueue — MUST be preserved: burst cap runs before consent so a
// compromised opted-out renderer can't force a settings read per event.

import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { arch as osArch, platform as osPlatform, release as osRelease } from 'node:os'
import { app, net } from 'electron'
import type { CommonProps, EventName, EventProps, OptInVia } from '../../shared/telemetry-events'
import { TELEMETRY_NOTICE_VERSION } from '../../shared/telemetry-consent-types'
import { sessionLengthBucket } from '../../shared/telemetry-measures'
import type { Store } from '../persistence'
import { consumeBurstToken, resetBurstCapsForSession } from './burst-cap'
import { getCohortAtEmit } from './cohort-classifier'
import { resolveConsent } from './consent'
import { TelemetryEventQueue, type QueuedEvent } from './event-queue'
import { TelemetryHttpTransport, type TelemetryFetch } from './http-transport'
import { SentEventsLog } from './sent-events-log'
import { envelopeCommonFrom } from './telemetry-envelope'
import {
  resolveTelemetryIngestUrl,
  resolveTelemetryKey,
  telemetryKeyHeaders
} from './telemetry-endpoint'
import { commonPropsSchema, validate } from './validator'

// NOTE: config/scripts/verify-telemetry-constants.mjs greps `const TELEMETRY_ENABLED = true|false`; keep that shape or update its regex.
const TELEMETRY_ENABLED = true

// The `globalThis` read is for vitest, which skips electron-vite's `define` pass.
const BUILD_IDENTITY: 'stable' | 'rc' | null =
  typeof ORCA_BUILD_IDENTITY !== 'undefined'
    ? ORCA_BUILD_IDENTITY
    : ((globalThis as { ORCA_BUILD_IDENTITY?: 'stable' | 'rc' | null }).ORCA_BUILD_IDENTITY ?? null)

/** Sink seam so tests observe enqueued events without a network. */
export type TelemetrySink = {
  enqueue(event: QueuedEvent): void
  shutdown(timeoutMs: number): Promise<void>
}

// Module-level singletons — one Store / process / telemetry session; threading `store` everywhere buys nothing.
let sink: TelemetrySink | null = null
let transport: TelemetryHttpTransport | null = null
let queue: TelemetryEventQueue | null = null
let sentLog: SentEventsLog | null = null
let sessionId: string | null = null
let sessionStartedAt = 0
let seq = 0
let commonProps: CommonProps | null = null
let shuttingDown = false
let storeRef: Store | null = null

// Test-only transport-gate override (`_enableTransportForTests`) so tests exercise the full pipeline without a key.
let testTransportEnabled = false

// First-launch `app_opened` gate: no events transmit until the notice resolves; keep mark+emit atomic.
let appOpenedTrackedThisSession = false

function buildCommonProps(installId: string, sid: string): CommonProps {
  // Don't truncate here; the validator's `.max(64)` is authoritative, so an over-long string drops rather than being silently masked.
  return {
    app_version: app.getVersion(),
    platform: osPlatform(),
    arch: osArch(),
    os_release: osRelease(),
    install_id: installId,
    session_id: sid,
    channel: BUILD_IDENTITY ?? 'dev',
    locale: app.getLocale().slice(0, 16)
  }
}

function telemetryFilePath(name: string): string | null {
  try {
    return join(app.getPath('userData'), name)
  } catch {
    return null
  }
}

function isTransportEnabled(): boolean {
  return testTransportEnabled || (TELEMETRY_ENABLED && resolveTelemetryKey() !== null)
}

export function initTelemetry(store: Store): void {
  // Set unconditionally so `setOptIn` can persist opt-out to disk even when the transport is off.
  storeRef = store
  resetBurstCapsForSession()
  shuttingDown = false
  sessionStartedAt = Date.now()
  seq = 0
  // Reset per session: the "no app_opened until the notice resolves" invariant is per-launch, not per-install.
  appOpenedTrackedThisSession = false

  sentLog = new SentEventsLog(telemetryFilePath('telemetry-sent.json'))
  sentLog.load()
  if (!isTransportEnabled()) {
    return
  }

  const installId = store.getSettings().telemetry?.installId
  if (!installId) {
    // Migration guarantees installId; if missing, don't transmit with an absent identity.
    console.warn('[telemetry] installId missing after migration; skipping transport init')
    return
  }
  sessionId = randomUUID()
  if (!applyCommonProps(installId)) {
    return
  }

  queue = new TelemetryEventQueue({ filePath: telemetryFilePath('telemetry-queue.ndjson') })
  queue.load()
  const log = sentLog
  transport = new TelemetryHttpTransport({
    queue,
    // Why net.fetch: it follows the OS proxy settings client networks depend on.
    fetch: ((url, init) =>
      net.fetch(url, { ...init, body: new Uint8Array(init.body) })) as TelemetryFetch,
    url: resolveTelemetryIngestUrl,
    headers: telemetryKeyHeaders,
    identity: () =>
      commonProps
        ? { installId: commonProps.install_id, common: envelopeCommonFrom(commonProps) }
        : null,
    onSent: (envelope) => log.recordBatch(envelope)
  })
  transport.start()
  sink = transport
  // Why: events queued by an earlier session go out soon after launch rather than a minute later.
  void transport.flush()
}

// Fail-closed: a bad identity would collapse all events into one install, so validate once per identity.
function applyCommonProps(installId: string): boolean {
  const next = buildCommonProps(installId, sessionId ?? randomUUID())
  if (!commonPropsSchema.safeParse(next).success) {
    console.warn('[telemetry] common props failed schema validation; skipping transport init')
    commonProps = null
    return false
  }
  commonProps = next
  return true
}

function enqueueValidated(name: EventName, props: Record<string, unknown>): void {
  if (!sink || !commonProps) {
    return
  }
  sink.enqueue({
    name,
    ts: new Date().toISOString(),
    session_id: commonProps.session_id,
    seq: seq++,
    props
  })
}

// No-op unless the transport is enabled (release key baked in, or MUSTER_TELEMETRY_KEY set at runtime).
export function track<N extends EventName>(name: N, props: EventProps<N>): void {
  if (!isTransportEnabled()) {
    return
  }

  // (1) Shutdown gate: late IPC arrivals must not enqueue against a flushing transport.
  if (shuttingDown) {
    return
  }
  if (!sink || !commonProps || !storeRef) {
    return
  }

  // (2) Burst cap before consent: the O(1) cap drops floods before the costly settings read, so a compromised opted-out renderer can't burn CPU.
  if (!consumeBurstToken(name)) {
    return
  }

  // (3) Consent resolve — reads live settings every call so it can't drift from persisted state / env-var precedence.
  const consent = resolveConsent(storeRef.getSettings())
  if (consent.effective !== 'enabled') {
    return
  }

  // (4) Validator — single enforcement point for schema, enum, key set, and length caps.
  const result = validate(name, props)
  if (!result.ok) {
    return
  }

  // (5) Enqueue. The transport batches and retries; the disk queue survives quits.
  enqueueValidated(name, result.props as Record<string, unknown>)
}

function persistTelemetry(update: { optedIn: boolean; noticeVersion?: number }): void {
  if (!storeRef) {
    return
  }
  const settings = storeRef.getSettings()
  // Deep-merge (persistence.ts updateSettings) so flipping `optedIn` won't clobber `installId`.
  storeRef.updateSettings({
    telemetry: {
      ...(settings.telemetry ?? { installId: '', existedBeforeTelemetryRelease: true }),
      ...update
    }
  })
}

export async function setOptIn(via: OptInVia, optedIn: boolean): Promise<void> {
  if (!storeRef) {
    return
  }
  if (optedIn) {
    persistTelemetry({ optedIn })
    track('telemetry_opted_in', { via })
    return
  }
  // The one event that must go out against the new preference, so the opt-out flow is measurable.
  // Validated and enqueued directly because `track()` would drop it once consent flips.
  const consentBefore = resolveConsent(storeRef.getSettings())
  persistTelemetry({ optedIn })
  if (
    consentBefore.effective === 'enabled' &&
    !shuttingDown &&
    isTransportEnabled() &&
    consumeBurstToken('telemetry_opted_out')
  ) {
    const validated = validate('telemetry_opted_out', { via })
    if (validated.ok) {
      enqueueValidated('telemetry_opted_out', validated.props as Record<string, unknown>)
    }
  }
}

/** First-launch notice: records the answer; nothing was sent before it. */
export async function answerTelemetryNotice(optedIn: boolean): Promise<void> {
  if (!storeRef) {
    return
  }
  persistTelemetry({ optedIn, noticeVersion: TELEMETRY_NOTICE_VERSION })
  if (optedIn) {
    track('telemetry_opted_in', { via: 'first_launch_notice' })
    // Why: the notice is the first eligible moment for app_opened this session.
    trackAppOpenedOnce()
  }
}

export function trackAppOpenedOnce(): void {
  if (appOpenedTrackedThisSession) {
    return
  }
  appOpenedTrackedThisSession = true
  // Why: `nth_repo_added: 0` marks the session-zero / pre-repo cohort. See docs/onboarding-funnel-cohort-addendum.md.
  track('app_opened', { ...getCohortAtEmit() })
}

export function getSentEvents(): ReturnType<SentEventsLog['list']> {
  return sentLog?.list() ?? []
}

/** New random install ID; queued events tied to the old ID are discarded, not re-labelled. */
export function resetInstallId(): string | null {
  if (!storeRef) {
    return null
  }
  const installId = randomUUID()
  const settings = storeRef.getSettings()
  storeRef.updateSettings({
    telemetry: {
      ...(settings.telemetry ?? { optedIn: true, existedBeforeTelemetryRelease: false }),
      installId
    }
  })
  queue?.clear()
  sentLog?.clear()
  transport?.resetBackoff()
  if (commonProps) {
    applyCommonProps(installId)
  }
  return installId
}

/** For a process about to die: the debounced queue write would never run. */
export function persistTelemetryQueueNow(): void {
  try {
    queue?.persistNow()
  } catch {
    // A failed write must not turn a crash report into a second fault.
  }
}

export function getInstallId(): string | null {
  return storeRef?.getSettings().telemetry?.installId ?? null
}

export async function shutdownTelemetry(): Promise<void> {
  // Set the gate before flush so late IPC-arrived tracks drop instead of enqueuing mid-flush.
  if (!shuttingDown && sink && commonProps) {
    track('app_session_ended', {
      duration_bucket: sessionLengthBucket(Date.now() - sessionStartedAt)
    })
  }
  shuttingDown = true
  const instance = sink
  if (!instance) {
    return
  }
  try {
    // Bounded flush caps at 2s, so quit delay rises by at most that.
    await instance.shutdown(2_000)
  } catch (err) {
    // Telemetry must never crash the app on quit. Swallow.
    console.warn('[telemetry] shutdown error (ignored):', err)
  }
}

// Test-only introspection: `_`-prefixed helpers inject a fake sink and observe enqueues; not a runtime API.

export function _setSinkForTests(next: TelemetrySink | null): void {
  sink = next
}

export function _setCommonPropsForTests(props: CommonProps | null): void {
  commonProps = props
}

export function _setStoreForTests(store: Store | null): void {
  storeRef = store
}

export function _setShuttingDownForTests(value: boolean): void {
  shuttingDown = value
}

export function _getSessionIdForTests(): string | null {
  return sessionId
}

export function _enableTransportForTests(enabled: boolean): void {
  testTransportEnabled = enabled
}

export function _resetFirstAppOpenedFiredForTests(): void {
  appOpenedTrackedThisSession = false
}
