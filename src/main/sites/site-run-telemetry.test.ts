import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SiteRunCancelledError } from './pipeline-contract'
import {
  setSiteTelemetrySink,
  siteRunHostOf,
  trackSiteRunFinished,
  trackSiteSshConnectFailed
} from './site-run-telemetry'
import { createSiteRunService, type SiteRunJob } from './site-run-service'

const sink = vi.fn()
let baseDir = ''

beforeEach(() => {
  baseDir = mkdtempSync(join(tmpdir(), 'muster-run-telemetry-'))
  sink.mockClear()
  setSiteTelemetrySink(sink)
})

afterEach(() => {
  setSiteTelemetrySink(null)
  rmSync(baseDir, { recursive: true, force: true })
})

async function runJob(
  job: SiteRunJob,
  extra: { trigger?: 'ui' | 'mcp'; host?: 'local' | 'ssh' } = {}
): Promise<void> {
  const service = createSiteRunService({ baseDir, emit: () => {} })
  const run = service.start({
    siteId: 'site-1',
    siteName: 'Acme',
    group: 'deploy',
    environment: 'main',
    branch: 'main',
    job,
    ...extra
  })
  await service.waitFor(run.id)
}

describe('site_run_finished from the run service', () => {
  it('emits once for a succeeded run with its step count', async () => {
    await runJob(
      async (context) => {
        context.status('Connecting')
        context.status('Uploading')
      },
      { trigger: 'mcp', host: 'local' }
    )
    expect(sink.mock.calls).toEqual([
      [
        'site_run_finished',
        {
          kind: 'deploy',
          trigger: 'mcp',
          host: 'local',
          result: 'ok',
          step_count: '2to5',
          duration: 'lt1s'
        }
      ]
    ])
  })

  it('classifies a failed run without sending its message', async () => {
    await runJob(async () => {
      throw new Error('Permission denied (publickey) on secret-host')
    })
    expect(sink).toHaveBeenCalledTimes(1)
    expect(sink.mock.calls[0][1]).toMatchObject({
      trigger: 'ui',
      host: 'ssh',
      result: 'failed',
      failure_class: 'auth'
    })
    expect(JSON.stringify(sink.mock.calls)).not.toContain('secret-host')
  })

  it('reports a cancelled run as cancelled', async () => {
    await runJob(async () => {
      throw new SiteRunCancelledError()
    })
    expect(sink.mock.calls[0][1]).toMatchObject({ result: 'cancelled' })
    expect(sink.mock.calls[0][1]).not.toHaveProperty('failure_class')
  })
})

describe('site run telemetry helpers', () => {
  it('treats only loopback hosts as local', () => {
    expect(['localhost', '127.0.0.1', '::1', 'example.com', '', null].map(siteRunHostOf)).toEqual([
      'local',
      'local',
      'local',
      'ssh',
      'ssh',
      'ssh'
    ])
  })

  it('maps a blocked run to refused', () => {
    trackSiteRunFinished(
      { kind: 'import', trigger: 'mcp', host: 'ssh' },
      { status: 'refused', stepCount: 0, durationMs: 0 }
    )
    expect(sink.mock.calls[0][1]).toMatchObject({ result: 'refused', step_count: '0' })
  })

  it('reports the ssh connect stage and skips cancellations', () => {
    trackSiteSshConnectFailed(
      Object.assign(new Error('getaddrinfo ENOTFOUND host'), { code: 'ENOTFOUND' })
    )
    trackSiteSshConnectFailed(new Error('All configured authentication methods failed'))
    trackSiteSshConnectFailed(new Error('Host key verification failed'))
    trackSiteSshConnectFailed(Object.assign(new Error('x'), { name: 'AbortError' }))
    expect(sink.mock.calls).toEqual([
      ['site_ssh_connect_failed', { failure_class: 'network', stage: 'dns' }],
      ['site_ssh_connect_failed', { failure_class: 'auth', stage: 'auth' }],
      ['site_ssh_connect_failed', { failure_class: 'other', stage: 'host_key' }]
    ])
  })

  it('never lets a throwing sink escape', () => {
    setSiteTelemetrySink(() => {
      throw new Error('sink down')
    })
    expect(() =>
      trackSiteRunFinished(
        { kind: 'import', trigger: 'ui', host: 'ssh' },
        { status: 'succeeded', stepCount: 1, durationMs: 10 }
      )
    ).not.toThrow()
  })
})
