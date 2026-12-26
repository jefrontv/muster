export class ActiveCollabApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly isAuthError: boolean,
    /** Body `message`/`type` verbatim (redacted), for callers branching on them. */
    readonly apiMessage: string | null = null,
    readonly apiType: string | null = null,
    /** True only when the connection was never made, so a write cannot have happened. */
    readonly neverSent = false
  ) {
    super(message)
    this.name = 'ActiveCollabApiError'
  }
}
