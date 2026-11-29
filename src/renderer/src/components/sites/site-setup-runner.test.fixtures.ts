// Shared by the runner's behaviour and telemetry tests.
import { vi } from 'vitest'
import type { SiteSetupPlan } from '../../../../shared/site-setup-flow-types'
import type { SiteSetupChoices, SiteSetupSource } from './site-setup-choices'
import { allImportToggles } from './site-setup-choices'
import type { SiteSetupRunnerApi } from './site-setup-runner'

export const REPO_SOURCE: SiteSetupSource = {
  kind: 'repo',
  destinationRoot: '/Sites',
  repo: {
    provider: 'bitbucket',
    fullName: 'efront_au/flex',
    cloneUrl: 'git@bitbucket.org:efront_au/flex.git',
    description: '',
    updatedAt: null,
    isPrivate: true
  }
}

export function choices(overrides: Partial<SiteSetupChoices> = {}): SiteSetupChoices {
  return {
    serve: { enabled: true, stack: 'localwp', domain: 'flex.local' },
    https: true,
    import: {
      enabled: true,
      environment: 'main',
      toggles: allImportToggles()
    },
    ...overrides
  }
}

export function plan(
  overrides: Partial<SiteSetupPlan['stack']> = {},
  importReady = true
): SiteSetupPlan {
  return {
    siteId: 'site-1',
    stages: [],
    clone: { connectorConfigured: true, targets: [], error: '' },
    stack: {
      supported: true,
      alreadyLocalWp: false,
      alternatives: [],
      hasWordPress: false,
      stack: 'plain',
      suggestedDomain: 'flex.local',
      reason: '',
      ...overrides
    },
    import: {
      ready: importReady,
      blockedBy: importReady ? [] : ['no-ssh-password'],
      confirmable: false,
      environment: 'main',
      enabledStepCount: 4
    }
  } as unknown as SiteSetupPlan
}

export type Calls = string[]

export function fakeApi(options: {
  plan?: SiteSetupPlan
  migrationOk?: boolean
  servedDomain?: string
  calls: Calls
  runEvents?: { emit: (event: unknown) => void }
}): SiteSetupRunnerApi {
  let runListener: ((event: unknown) => void) | null = null
  if (options.runEvents) {
    options.runEvents.emit = (event) => runListener?.(event)
  }
  const ok = <T>(value: T): { ok: true; value: T } => ({ ok: true, value })
  return {
    repos: {
      clone: vi.fn(async (args: { url: string; destination: string }) => {
        options.calls.push(`clone ${args.destination}`)
        return { id: 'repo-1', path: `${args.destination}/flex` }
      }),
      cloneAbort: vi.fn(async () => {
        options.calls.push('cloneAbort')
      }),
      onCloneProgress: vi.fn(() => () => {}),
      onCloneLog: vi.fn(() => () => {})
    },
    sites: {
      create: vi.fn(async () => {
        options.calls.push('sites.create')
        return ok({ site: { id: 'site-1' } })
      }),
      upsertEnvironment: vi.fn(async () => {
        options.calls.push('upsertEnvironment')
        return ok({})
      })
    },
    siteBind: { confirm: vi.fn() },
    siteSetup: {
      plan: vi.fn(async () => {
        options.calls.push('plan')
        return ok(options.plan ?? plan())
      })
    },
    siteStacks: {
      onMigrationProgress: vi.fn(() => () => {}),
      setDomain: vi.fn(),
      adoptServing: vi.fn(async () => {
        options.calls.push('adoptServing')
        return ok({
          stack: 'localwp' as const,
          domain: options.servedDomain ?? 'flex.local'
        })
      }),
      previewMigration: vi.fn(async () => {
        options.calls.push('previewMigration')
        return ok({ ok: true, blockedReason: '', mode: 'create', moves: [], appPublicEntries: [] })
      }),
      runMigration: vi.fn(async () => {
        options.calls.push('runMigration')
        return options.migrationOk === false
          ? ok({
              ok: false,
              message: 'Domain flex.local is already taken',
              plan: { mode: 'create' }
            })
          : ok({ ok: true, message: 'ready', plan: { mode: 'create' } })
      })
    },
    localwpCert: {
      status: vi.fn(async () => {
        options.calls.push('cert.status')
        return ok({ supported: true, exists: false, trusted: true, reason: '', certPath: '' })
      }),
      trust: vi.fn(),
      ensure: vi.fn(),
      cancelEnsure: vi.fn()
    },
    siteRuns: {
      onEvent: vi.fn((listener: (event: unknown) => void) => {
        runListener = listener
        return () => {
          runListener = null
        }
      }),
      start: vi.fn(async () => {
        options.calls.push('siteRuns.start')
        return ok({ id: 'run-1', status: 'running' })
      }),
      cancel: vi.fn(async (runId: string) => {
        options.calls.push(`siteRuns.cancel ${runId}`)
        return ok(true)
      })
    }
  } as unknown as SiteSetupRunnerApi
}

export const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))
