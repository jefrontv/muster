// Privacy pane controls over usage data: view and export what was sent, show
// and reset the install ID, and ask the server to delete this install's events.
// Same threat model as ipc/telemetry.ts: mutations share the per-session consent-mutation cap.

import { dialog, ipcMain } from 'electron'
import { writeFile } from 'node:fs/promises'
import { consumeConsentMutationToken } from '../telemetry/burst-cap'
import { getInstallId, getSentEvents, resetInstallId } from '../telemetry/client'
import { requestTelemetryDeletion } from '../telemetry/delete-my-data'
import type {
  SentEventRecord,
  TelemetryDeletionResult,
  TelemetryExportResult
} from '../../shared/telemetry-privacy-types'

export function registerTelemetryPrivacyHandlers(): void {
  ipcMain.handle('telemetry:getSentEvents', (): SentEventRecord[] => getSentEvents())

  ipcMain.handle('telemetry:getInstallId', (): string | null => getInstallId())

  ipcMain.handle('telemetry:exportSentEvents', async (): Promise<TelemetryExportResult> => {
    const result = await dialog.showSaveDialog({
      defaultPath: 'muster-usage-data.json',
      filters: [{ name: 'JSON', extensions: ['json'] }]
    })
    if (result.canceled || !result.filePath) {
      return { ok: true, saved: false }
    }
    try {
      await writeFile(result.filePath, `${JSON.stringify(getSentEvents(), null, 2)}\n`, 'utf8')
      return { ok: true, saved: true }
    } catch {
      return { ok: false, error: 'could not write the file' }
    }
  })

  ipcMain.handle('telemetry:resetInstallId', (): string | null => {
    if (!consumeConsentMutationToken()) {
      return getInstallId()
    }
    return resetInstallId()
  })

  ipcMain.handle('telemetry:deleteMyData', async (): Promise<TelemetryDeletionResult> => {
    const installId = getInstallId()
    if (!installId) {
      return { ok: false, error: 'no install ID' }
    }
    if (!consumeConsentMutationToken()) {
      return { ok: false, error: 'too many requests this session' }
    }
    const result = await requestTelemetryDeletion(installId)
    if (result.ok) {
      // Why: a fresh ID keeps later events from re-linking to the deleted history.
      resetInstallId()
    }
    return result
  })
}
