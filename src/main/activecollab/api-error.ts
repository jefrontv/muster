export class ActiveCollabApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly isAuthError: boolean,
    /** Body `message`/`type` verbatim (redacted), for callers branching on them. */
    readonly apiMessage: string | null = null,
    readonly apiType: string | null = null
  ) {
    super(message)
    this.name = 'ActiveCollabApiError'
  }
}
