// The Requests tab's own Chromium session: Node's fetch ignores the system keychain, Chromium uses it.
import { session, type Session } from 'electron'
import { isLocalDevHost } from './local-dev-host'

let requestsSession: Session | null = null

function getRequestsSession(): Session {
  if (requestsSession) {
    return requestsSession
  }
  // In memory, so cookies never mix with the browser tabs or outlive the app.
  const created = session.fromPartition('muster-requests')
  created.setCertificateVerifyProc((request, callback) => {
    // Why: local dev sites use self-signed certs; public hosts keep Chromium's verdict (-3).
    callback(request.errorCode !== 0 && isLocalDevHost(request.hostname) ? 0 : -3)
  })
  requestsSession = created
  return created
}

export const requestsSessionFetch: typeof fetch = (input, init) =>
  getRequestsSession().fetch(input instanceof URL ? input.toString() : input, init)
