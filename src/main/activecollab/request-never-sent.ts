// Tells a request that never left this machine from one the instance may have acted on.

import { ActiveCollabApiError } from './api-error'

const CONNECT_SYSCALLS: readonly unknown[] = ['connect', 'getaddrinfo']

/** Unknown faults answer false: replaying a write that did arrive creates it twice. */
export function acRequestNeverSent(error: unknown): boolean {
  // undici reports the socket fault as the cause of a generic "fetch failed".
  const fault = error instanceof Error && error.cause !== undefined ? error.cause : error
  if (fault instanceof AggregateError) {
    // One entry per address tried (IPv6 then IPv4).
    return fault.errors.length > 0 && fault.errors.every(isConnectFault)
  }
  return isConnectFault(fault)
}

/** `message` must already be redacted. */
export function acNetworkFault(message: string, cause: unknown): ActiveCollabApiError {
  return new ActiveCollabApiError(message, 0, false, null, null, acRequestNeverSent(cause))
}

function isConnectFault(fault: unknown): boolean {
  const { code, syscall } = (fault ?? {}) as { code?: unknown; syscall?: unknown }
  return code === 'UND_ERR_CONNECT_TIMEOUT' || CONNECT_SYSCALLS.includes(syscall)
}
