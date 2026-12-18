// Tells every window when Muster starts or stops holding back ActiveCollab requests, so the
// renderer can ask the user to re-authenticate. LOCAL ONLY, like the unread counts: the gate
// guards the credential in THIS machine's keychain.

import path from 'node:path'
import { BrowserWindow } from 'electron'
import type { ActiveCollabAuthBlock } from '../../shared/activecollab-types'
import { enableAcAuthGate } from '../activecollab/auth-gate'
import { getActiveCollabStoredAuthBlock } from '../activecollab/credential-store'
import { getCanonicalUserDataPath } from '../persistence'

export function acAuthBlockStatus(): ActiveCollabAuthBlock | null {
  return getActiveCollabStoredAuthBlock()
}

export function broadcastAcAuthBlock(): void {
  const block = acAuthBlockStatus()
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed()) {
      window.webContents.send('activecollab:authBlockChanged', block)
    }
  }
}

export function enableAcAuthBlockGate(): void {
  enableAcAuthGate({
    filePath: path.join(getCanonicalUserDataPath(), 'activecollab-auth-gate.json'),
    onChange: broadcastAcAuthBlock
  })
}
