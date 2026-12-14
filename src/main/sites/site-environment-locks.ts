// The app's one lock store, under userData beside site-secrets/, shared by the GUI and MCP process.

import { readFileSync } from 'node:fs'
import path from 'node:path'
import { getCanonicalUserDataPath } from '../persistence'
import {
  createSiteEnvironmentLockStore,
  SITE_ENVIRONMENT_LOCKS_FILENAME,
  type SiteEnvironmentLockStore
} from './site-environment-lock-store'
import { secretPath } from './site-secret-store'

let instance: SiteEnvironmentLockStore | null = null

export function siteEnvironmentLockFilePath(): string {
  return path.join(getCanonicalUserDataPath(), SITE_ENVIRONMENT_LOCKS_FILENAME)
}

export function siteEnvironmentLocks(): SiteEnvironmentLockStore {
  instance ??= createSiteEnvironmentLockStore({
    filePath: siteEnvironmentLockFilePath(),
    readSshSecretBytes: (siteId, environmentName) => {
      try {
        return readFileSync(secretPath(siteId, environmentName, 'ssh'))
      } catch {
        return null
      }
    }
  })
  return instance
}

export function setSiteEnvironmentLocksForTests(store: SiteEnvironmentLockStore | null): void {
  instance = store
}
