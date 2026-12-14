// Which site environments Muster must not open SSH to.
//
// Agents retry failed SSH calls, and every rejected login counts toward the server firewall's ban
// threshold. One rejected login locks the environment here, and every site SSH connection checks
// this file first. It is a file of its own (not a field on Site) because the MCP server is a second
// process: the GUI saves Site records whole and would overwrite a lock the MCP process wrote.

import { createHash, randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { resolveSiteSshPort, type Site, type SiteEnvironment } from '../../shared/site-types'
import type {
  SiteEnvironmentLock,
  SiteEnvironmentLockReason
} from '../../shared/site-environment-lock-types'

export const SITE_ENVIRONMENT_LOCKS_FILENAME = 'site-environment-locks.json'

type LockFile = {
  version: 1
  locks: Record<string, SiteEnvironmentLock>
}

export type SiteConnectAttempt = {
  siteId: string
  environmentName: string
  environment: SiteEnvironment
  detail: string
  source: string
}

export type SiteEnvironmentLockStore = {
  readonly filePath: string
  /** The lock in force, or null. Drops an auth lock whose connection details have since changed. */
  getLiveLock: (
    siteId: string,
    environmentName: string,
    environment: SiteEnvironment | undefined
  ) => SiteEnvironmentLock | null
  liveLocksForSite: (site: Site) => Record<string, SiteEnvironmentLock>
  recordAuthRejected: (attempt: SiteConnectAttempt) => SiteEnvironmentLock
  /** A refused or timed-out connect: this IP may already be blocked, so one is enough. */
  recordUnreachable: (attempt: SiteConnectAttempt) => SiteEnvironmentLock
  unlock: (siteId: string, environmentName: string) => boolean
  listLocks: () => SiteEnvironmentLock[]
}

export type SiteEnvironmentLockStoreOptions = {
  filePath: string
  /** Bytes of the stored (encrypted) SSH secret, or null when none is stored. */
  readSshSecretBytes: (siteId: string, environmentName: string) => Buffer | null
  now?: () => number
}

// Why JSON of a tuple: environment names are user text and may contain any separator.
function lockKey(siteId: string, environmentName: string): string {
  return JSON.stringify([siteId, environmentName])
}

function emptyFile(): LockFile {
  return { version: 1, locks: {} }
}

export function describeLockTarget(environment: SiteEnvironment): string {
  return `${environment.username.trim()}@${environment.hostname.trim()}:${resolveSiteSshPort(environment.sshPort)}`
}

export function createSiteEnvironmentLockStore(
  options: SiteEnvironmentLockStoreOptions
): SiteEnvironmentLockStore {
  const now = options.now ?? Date.now

  const read = (): LockFile => {
    try {
      const parsed = JSON.parse(readFileSync(options.filePath, 'utf8')) as Partial<LockFile>
      return {
        version: 1,
        locks: parsed.locks && typeof parsed.locks === 'object' ? parsed.locks : {}
      }
    } catch {
      // Missing or corrupt: nothing is locked. A torn write cannot happen (rename below).
      return emptyFile()
    }
  }

  const save = (file: LockFile): void => {
    mkdirSync(path.dirname(options.filePath), { recursive: true })
    const temp = `${options.filePath}.${process.pid}.${randomUUID()}.tmp`
    try {
      writeFileSync(temp, JSON.stringify(file, null, 2), { mode: 0o600 })
      renameSync(temp, options.filePath)
    } catch (error) {
      rmSync(temp, { force: true })
      throw error
    }
  }

  const fingerprint = (
    siteId: string,
    environmentName: string,
    environment: SiteEnvironment
  ): string => {
    // Hashes the ciphertext, never the password: a changed password changes the stored blob.
    const secret = options.readSshSecretBytes(siteId, environmentName)
    const secretDigest = secret ? createHash('sha256').update(secret).digest('hex') : ''
    return createHash('sha256')
      .update(
        JSON.stringify([
          environment.hostname.trim(),
          resolveSiteSshPort(environment.sshPort),
          environment.username.trim(),
          environment.sshUseAgent === true,
          secretDigest
        ])
      )
      .digest('hex')
  }

  const lock = (
    file: LockFile,
    attempt: SiteConnectAttempt,
    reason: SiteEnvironmentLockReason
  ): SiteEnvironmentLock => {
    const key = lockKey(attempt.siteId, attempt.environmentName)
    const created: SiteEnvironmentLock = {
      siteId: attempt.siteId,
      environment: attempt.environmentName,
      reason,
      lockedAt: now(),
      target: describeLockTarget(attempt.environment),
      detail: attempt.detail,
      source: attempt.source,
      credentialFingerprint: fingerprint(
        attempt.siteId,
        attempt.environmentName,
        attempt.environment
      )
    }
    file.locks[key] = created
    save(file)
    return created
  }

  const getLiveLock: SiteEnvironmentLockStore['getLiveLock'] = (
    siteId,
    environmentName,
    environment
  ) => {
    const file = read()
    const key = lockKey(siteId, environmentName)
    const existing = file.locks[key]
    if (!existing) {
      return null
    }
    // An unreachable lock survives edits: the details may be right and the IP banned.
    if (
      existing.reason === 'auth-rejected' &&
      environment &&
      fingerprint(siteId, environmentName, environment) !== existing.credentialFingerprint
    ) {
      delete file.locks[key]
      try {
        save(file)
      } catch {
        // The details changed either way; the next successful write drops the stale entry.
      }
      return null
    }
    return existing
  }

  return {
    filePath: options.filePath,
    getLiveLock,
    liveLocksForSite: (site) => {
      const locks: Record<string, SiteEnvironmentLock> = {}
      for (const existing of Object.values(read().locks)) {
        if (existing.siteId !== site.id) {
          continue
        }
        const environment = site.environments[existing.environment]
        // A lock on a removed environment has nothing to show and nothing to block.
        if (!environment) {
          continue
        }
        const live = getLiveLock(site.id, existing.environment, environment)
        if (live) {
          locks[existing.environment] = live
        }
      }
      return locks
    },
    recordAuthRejected: (attempt) => lock(read(), attempt, 'auth-rejected'),
    recordUnreachable: (attempt) => lock(read(), attempt, 'unreachable'),
    unlock: (siteId, environmentName) => {
      const file = read()
      const key = lockKey(siteId, environmentName)
      const had = Boolean(file.locks[key])
      delete file.locks[key]
      if (had) {
        save(file)
      }
      return had
    },
    listLocks: () => Object.values(read().locks)
  }
}
