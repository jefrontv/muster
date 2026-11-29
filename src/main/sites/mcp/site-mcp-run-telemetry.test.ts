import { afterEach, describe, expect, it, vi } from 'vitest'
import { setSiteTelemetrySink } from '../site-run-telemetry'
import { call, createFakeContext, environment, siteRecord } from './site-mcp-fake-context'

afterEach(() => setSiteTelemetrySink(null))

describe('site_run_finished for refused MCP runs', () => {
  it('reports a deploy the branch check refused, with the environment host kind', async () => {
    const sink = vi.fn()
    setSiteTelemetrySink(sink)
    const site = siteRecord({ environments: { main: environment({ hostname: '127.0.0.1' }) } })
    const context = createFakeContext([site], { branch: 'feature/login' })
    const { payload } = await call(context, 'run_deploy_functions', {})
    expect(payload).toMatchObject({ ok: false, blocked: true })
    expect(context.started).toHaveLength(0)
    expect(sink.mock.calls).toEqual([
      [
        'site_run_finished',
        {
          kind: 'deploy',
          trigger: 'mcp',
          host: 'local',
          result: 'refused',
          step_count: '0',
          duration: 'lt1s'
        }
      ]
    ])
  })
})
