// Remembers what ActiveCollab refused, across restarts, so a dead token or an IP lockout costs no
// further requests. ActiveCollab 9 counts every rejected token as a failed sign-in and locks the
// caller's IP past its limit, which takes the whole office's browsers down with it.
//
// Inert until enableAcAuthGate() runs, so tests and hosts that never opt in keep the plain transport.

import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import type { ActiveCollabAuthBlock } from '../../shared/activecollab-types'
import { writeSecureFile } from '../../shared/secure-file'
import { ActiveCollabApiError } from './api-error'

/** How long every request, sign-in included, is held back after a lockout 403. */
export const AC_LOCKOUT_COOLDOWN_MS = 30 * 60_000

type AcAuthGateState = {
  /** A hash, never the token: this file is plain JSON. */
  rejectedTokenHash: string | null
  lockedUntil: number | null
}

export type AcAuthGateConfig = {
  /** Null keeps the state in memory only. */
  filePath: string | null
  now?: () => number
  onChange?: () => void
}

const EMPTY: AcAuthGateState = { rejectedTokenHash: null, lockedUntil: null }

let config: AcAuthGateConfig | null = null
let state: AcAuthGateState = EMPTY

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

function readState(filePath: string | null): AcAuthGateState {
  if (filePath === null) {
    return EMPTY
  }
  try {
    const raw = JSON.parse(readFileSync(filePath, 'utf8')) as Record<string, unknown>
    return {
      rejectedTokenHash: typeof raw.rejectedTokenHash === 'string' ? raw.rejectedTokenHash : null,
      lockedUntil:
        typeof raw.lockedUntil === 'number' && Number.isFinite(raw.lockedUntil)
          ? raw.lockedUntil
          : null
    }
  } catch {
    return EMPTY
  }
}

function update(next: AcAuthGateState): void {
  if (
    config === null ||
    (next.rejectedTokenHash === state.rejectedTokenHash && next.lockedUntil === state.lockedUntil)
  ) {
    return
  }
  state = next
  if (config.filePath !== null) {
    try {
      writeSecureFile(config.filePath, JSON.stringify(state))
    } catch (error) {
      console.warn('[activecollab] could not save the auth gate:', error)
    }
  }
  config.onChange?.()
}

export function enableAcAuthGate(next: AcAuthGateConfig): void {
  config = next
  state = readState(next.filePath)
}

export function disableAcAuthGate(): void {
  config = null
  state = EMPTY
}

/** Why a request with this token must not be sent, or null to send it. */
export function acAuthBlock(token: string | null): ActiveCollabAuthBlock | null {
  if (config === null) {
    return null
  }
  const now = (config.now ?? Date.now)()
  if (state.lockedUntil !== null && state.lockedUntil > now) {
    return { kind: 'locked', until: state.lockedUntil }
  }
  if (token !== null && token.length > 0 && state.rejectedTokenHash === hashToken(token)) {
    return { kind: 'rejected' }
  }
  return null
}

export function acRecordTokenRejected(token: string): void {
  if (config !== null && token.length > 0) {
    update({ ...state, rejectedTokenHash: hashToken(token) })
  }
}

export function acRecordLockout(): void {
  if (config !== null) {
    update({ ...state, lockedUntil: (config.now ?? Date.now)() + AC_LOCKOUT_COOLDOWN_MS })
  }
}

function lockoutError(until: number | null): ActiveCollabApiError {
  const at =
    until === null
      ? 'later'
      : `at ${new Date(until).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
  const message = `ActiveCollab is blocking this network after too many failed sign-ins. Muster will try again ${at}.`
  // Not an auth error: the token may be fine, so callers back off rather than stop.
  return new ActiveCollabApiError(message, 403, false, message, 'lockout')
}

/** Throws in place of a request the gate refuses, so no rejected token reaches the server. */
export function acAssertNotBlocked(token: string | null): void {
  const block = acAuthBlock(token)
  if (block?.kind === 'locked') {
    throw lockoutError(block.until)
  }
  if (block?.kind === 'rejected') {
    throw new ActiveCollabApiError(
      'ActiveCollab rejected the saved sign-in. Re-authenticate to continue.',
      401,
      true
    )
  }
}

/**
 * Records a refusal the gate must remember. Answers the error to throw for an IP lockout, which
 * ActiveCollab signals as a 403 with an empty body; a real permission refusal carries a message.
 */
export function acNoteRefusal(
  status: number,
  emptyBody: boolean,
  token: string | null
): ActiveCollabApiError | null {
  if (status === 403 && emptyBody) {
    acRecordLockout()
    const block = acAuthBlock(token)
    return lockoutError(block?.kind === 'locked' ? block.until : null)
  }
  if (status === 401 && token) {
    // ActiveCollab 9 never revives a rejected token, and each retry counts toward an IP lockout.
    acRecordTokenRejected(token)
  }
  return null
}

/** A successful sign-in proves the IP is not locked and replaces whatever token was rejected. */
export function acClearAuthBlocks(): void {
  update(EMPTY)
}
