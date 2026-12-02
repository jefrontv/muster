// The app's Requests and Lighthouse store, kept in the active profile's folder because repo ids belong to a profile.
import { join } from 'node:path'
import { safeStorage } from 'electron'
import { loadOrCreateProfileIndex } from '../orca-profiles/profile-index-store'
import {
  getOrcaProfileDirectory,
  getProfileUserDataPath
} from '../orca-profiles/profile-storage-paths'
import { createRequestEnvironmentCodec } from '../requests/request-environment-secrets'
import { createProjectToolDataStore, type ProjectToolDataStore } from './project-tool-data-store'

let store: ProjectToolDataStore | null = null

// Switching profiles relaunches the app, so the folder is resolved once.
export function projectToolData(): ProjectToolDataStore {
  if (!store) {
    const userData = getProfileUserDataPath()
    const profileId = loadOrCreateProfileIndex(userData).activeProfileId
    store = createProjectToolDataStore({
      rootDir: join(getOrcaProfileDirectory(profileId, userData), 'project-tool-data'),
      codecs: {
        'request-environments': createRequestEnvironmentCodec({
          available: () => safeStorage.isEncryptionAvailable(),
          encrypt: (text) => safeStorage.encryptString(text),
          decrypt: (data) => safeStorage.decryptString(data)
        })
      }
    })
  }
  return store
}
