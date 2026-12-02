// IPC for the Requests tab, plus the sendRequest service agent tools call.
import { ipcMain } from 'electron'
import { REQUESTS_IPC, type RequestSendInput } from '../../shared/requests-api-types'
import { HTTP_METHODS, type RequestSendResult } from '../../shared/requests-types'
import type { Store } from '../persistence'
import { projectToolData } from '../project-tool-data/project-tool-data'
import { registerProjectToolServices } from '../project-tool-data/project-tool-services'
import { sendLocalRequest, requestErrorResult } from '../requests/local-request-sender'
import { sendRemoteRequest } from '../requests/remote-request-sender'
import { resolveRequestConnectionId } from '../requests/request-host'
import { createRequestsService } from '../requests/requests-service'

function isSendInput(value: unknown): value is RequestSendInput {
  const input = value as Partial<RequestSendInput> | null
  return (
    !!input &&
    typeof input.sendId === 'string' &&
    typeof input.url === 'string' &&
    HTTP_METHODS.includes(input.method as never) &&
    Array.isArray(input.headers) &&
    Array.isArray(input.queryParams) &&
    !!input.body &&
    typeof input.body === 'object'
  )
}

export function registerRequestsHandlers(store: Store): void {
  const service = createRequestsService({
    resolveConnectionId: (worktreeId) => resolveRequestConnectionId(store, worktreeId),
    sendLocal: (message, options) => sendLocalRequest(message, options),
    sendRemote: (connectionId, message, options) =>
      sendRemoteRequest(connectionId, message, options),
    recordHistory: (projectId, entry) => {
      projectToolData().save(projectId, 'request-history', entry)
    }
  })
  ipcMain.removeHandler(REQUESTS_IPC.send)
  ipcMain.removeHandler(REQUESTS_IPC.cancel)
  ipcMain.handle(REQUESTS_IPC.send, (_event, input: unknown): Promise<RequestSendResult> => {
    if (!isSendInput(input)) {
      return Promise.resolve(requestErrorResult('This request is incomplete.', 0))
    }
    return service.send(input)
  })
  ipcMain.handle(REQUESTS_IPC.cancel, (_event, sendId: unknown) => {
    if (typeof sendId === 'string') {
      service.cancel(sendId)
    }
  })
  registerProjectToolServices({ sendRequest: (input) => service.send(input) })
}
