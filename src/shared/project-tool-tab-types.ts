// What a Requests or Lighthouse tab shows; persisted with the workspace session so tabs survive a restart.

export type ProjectToolTabState =
  | {
      kind: 'requests'
      requestId?: string
      /** Set by an agent so the tab sends once on open, then clears it. */
      autoSend?: boolean
    }
  | { kind: 'lighthouse'; runId?: string; url?: string }

export type ProjectToolTabKind = ProjectToolTabState['kind']

export function isProjectToolTabKind(value: unknown): value is ProjectToolTabKind {
  return value === 'requests' || value === 'lighthouse'
}
