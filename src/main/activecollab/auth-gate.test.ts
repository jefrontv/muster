import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  AC_LOCKOUT_COOLDOWN_MS,
  acAuthBlock,
  acClearAuthBlocks,
  disableAcAuthGate,
  enableAcAuthGate
} from './auth-gate'
import { ActiveCollabApiError, createAcHttp, type AcFetch } from './http'

const BASE = 'https://projects.efront.com.au'
const OLD_TOKEN = '1-oldTOKEN'
const NEW_TOKEN = '2-newTOKEN'

let now = 1_000_000
let dir: string
let onChange: ReturnType<typeof vi.fn<() => void>>

function client(token: string | null, responses: (() => Response)[]) {
  const calls: string[] = []
  let index = 0
  const fetchImpl: AcFetch = async (url) => {
    calls.push(url)
    const factory = responses[Math.min(index, responses.length - 1)]
    index += 1
    return factory()
  }
  const http = createAcHttp({ baseUrl: BASE, token, fetchImpl, sleepImpl: async () => {} })
  return { calls, http }
}

const empty = (status: number) => () => new Response(null, { status })
const json =
  (body: unknown, status = 200) =>
  () =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

async function failure(promise: Promise<unknown>): Promise<ActiveCollabApiError> {
  try {
    await promise
  } catch (error) {
    if (error instanceof ActiveCollabApiError) {
      return error
    }
    throw error
  }
  throw new Error('expected a rejection')
}

beforeEach(() => {
  now = 1_000_000
  dir = mkdtempSync(path.join(tmpdir(), 'ac-gate-'))
  onChange = vi.fn()
  enableAcAuthGate({ filePath: path.join(dir, 'gate.json'), now: () => now, onChange })
})

afterEach(() => {
  disableAcAuthGate()
  rmSync(dir, { recursive: true, force: true })
})

describe('ActiveCollab auth gate', () => {
  it('stops sending a token after one 401, and remembers it across restarts', async () => {
    const first = client(OLD_TOKEN, [json({ message: 'Unauthorized' }, 401)])
    expect((await failure(first.http.request('user-session'))).isAuthError).toBe(true)
    expect(onChange).toHaveBeenCalledTimes(1)

    const second = client(OLD_TOKEN, [json([])])
    const blocked = await failure(second.http.request('users/1/tasks'))
    expect(second.calls).toEqual([])
    expect(blocked.status).toBe(401)
    expect(blocked.isAuthError).toBe(true)

    // A restart reads the saved state back.
    disableAcAuthGate()
    enableAcAuthGate({ filePath: path.join(dir, 'gate.json'), now: () => now })
    expect(acAuthBlock(OLD_TOKEN)).toEqual({ kind: 'rejected' })
  })

  it('lets a new token through, and a sign-in clears the rejection', async () => {
    await failure(client(OLD_TOKEN, [json({}, 401)]).http.request('user-session'))
    const fresh = client(NEW_TOKEN, [json({ ok: true })])
    await fresh.http.request('user-session')
    expect(fresh.calls).toHaveLength(1)

    acClearAuthBlocks()
    expect(acAuthBlock(OLD_TOKEN)).toBeNull()
  })

  it('treats an empty 403 as an IP lockout that holds back every request, sign-in included', async () => {
    const locked = client(OLD_TOKEN, [empty(403)])
    const error = await failure(locked.http.request('users/1/tasks'))
    expect(error.status).toBe(403)
    // Not an auth error, so the poller backs off instead of asking for a new token.
    expect(error.isAuthError).toBe(false)

    const signIn = client(null, [json({ token: 'x' })])
    await failure(signIn.http.request('issue-token', { method: 'POST', form: {} }))
    expect(signIn.calls).toEqual([])

    now += AC_LOCKOUT_COOLDOWN_MS + 1
    await signIn.http.request('issue-token', { method: 'POST', form: {} })
    expect(signIn.calls).toHaveLength(1)
  })

  it('keeps a 403 with a message as a permission refusal, not a lockout', async () => {
    const denied = client(OLD_TOKEN, [json({ message: 'Access denied' }, 403)])
    expect((await failure(denied.http.request('projects/1'))).isAuthError).toBe(true)
    expect(acAuthBlock(OLD_TOKEN)).toBeNull()
  })

  it('is inert until enabled', async () => {
    disableAcAuthGate()
    await failure(client(OLD_TOKEN, [json({}, 401)]).http.request('user-session'))
    const again = client(OLD_TOKEN, [json([])])
    await again.http.request('user-session')
    expect(again.calls).toHaveLength(1)
  })
})
