import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  SAMPLE_NOTES,
  SAMPLE_OVERVIEW,
  SAMPLE_SUMMARY
} from '../../../../shared/lighthouse-export-fixture'

const mocks = vi.hoisted(() => ({
  connectionId: null as string | null,
  createBrowserTab: vi.fn(),
  openProjectPagesTab: vi.fn(),
  toast: { error: vi.fn(), success: vi.fn() }
}))

vi.mock('@/store', () => ({
  useAppStore: {
    getState: () => ({
      createBrowserTab: mocks.createBrowserTab,
      openProjectPagesTab: mocks.openProjectPagesTab
    })
  }
}))
vi.mock('@/lib/connection-context', () => ({ getConnectionId: () => mocks.connectionId }))
vi.mock('sonner', () => ({ toast: mocks.toast }))

import {
  exportLighthouseHtml,
  exportLighthousePdf,
  openLighthouseReportInBrowser,
  saveLighthouseToPages,
  type LighthouseExportTarget
} from './lighthouse-export-actions'

const api = {
  fs: { createDir: vi.fn(async () => undefined), writeFile: vi.fn(async () => undefined) },
  export: { htmlToPdf: vi.fn(async () => ({ success: true, filePath: '/tmp/a.pdf' })) },
  projectPages: {
    create: vi.fn(async () => ({ ok: true, value: { meta: { id: 'page-1' }, markdown: '' } }))
  },
  lighthouse: {
    reportPath: vi.fn(async () => ({ ok: true, value: '/data/reports/run-2.html' }))
  }
}

const target: LighthouseExportTarget = {
  projectId: 'repo:repo-1',
  worktreeId: 'repo-1::/work/acme',
  workspacePath: '/work/acme',
  overview: SAMPLE_OVERVIEW,
  summary: SAMPLE_SUMMARY,
  notes: SAMPLE_NOTES
}

beforeEach(() => {
  mocks.connectionId = null
  vi.stubGlobal('window', { api })
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

describe('lighthouse export actions', () => {
  it('writes the HTML overview into the workspace lighthouse folder', async () => {
    const path = await exportLighthouseHtml(target)
    expect(path).toMatch(/^\/work\/acme\/lighthouse\/example\.com-mobile-.*\.html$/)
    expect(api.fs.createDir).toHaveBeenCalledWith({
      dirPath: '/work/acme/lighthouse',
      connectionId: undefined
    })
    const written = (api.fs.writeFile.mock.calls as unknown[][])[0]?.[0] as { content: string }
    expect(written.content).toContain('Fix the <strong>hero image</strong> first.')
    const options = mocks.toast.success.mock.calls[0]?.[1] as { action?: unknown }
    expect(options.action).toBeDefined()
  })

  it('targets the SSH host and offers no local open for remote workspaces', async () => {
    mocks.connectionId = 'ssh-1'
    await exportLighthouseHtml(target)
    expect(api.fs.writeFile).toHaveBeenCalledWith(
      expect.objectContaining({ connectionId: 'ssh-1' })
    )
    const options = mocks.toast.success.mock.calls[0]?.[1] as { action?: unknown }
    expect(options.action).toBeUndefined()
  })

  it('refuses to export without a workspace folder', async () => {
    expect(await exportLighthouseHtml({ ...target, workspacePath: null })).toBeNull()
    expect(api.fs.writeFile).not.toHaveBeenCalled()
    expect(mocks.toast.error).toHaveBeenCalled()
  })

  it('opens the stored HTML report in a browser tab', async () => {
    await openLighthouseReportInBrowser(target)
    expect(api.lighthouse.reportPath).toHaveBeenCalledWith('repo:repo-1', 'run-2', 'html')
    expect(mocks.createBrowserTab).toHaveBeenCalledWith(
      target.worktreeId,
      'file:///data/reports/run-2.html',
      expect.objectContaining({ activate: true })
    )
  })

  it('prints the same HTML to PDF', async () => {
    await exportLighthousePdf(target)
    const args = (api.export.htmlToPdf.mock.calls as unknown[][])[0]?.[0] as { html: string }
    expect(args.html).toContain('<!doctype html>')
    expect(mocks.toast.success).toHaveBeenCalled()
  })

  it('saves the overview as a Pages page with notes and offers to open it', async () => {
    await saveLighthouseToPages(target)
    const [scope, input] = api.projectPages.create.mock.calls[0] as unknown as [
      string,
      { title: string; markdown: string }
    ]
    expect(scope).toBe('repo:repo-1')
    expect(input.title).toContain('example.com')
    expect(input.markdown).toContain('> Inline the critical CSS.')
    const options = mocks.toast.success.mock.calls[0]?.[1] as {
      action: { onClick: () => void }
    }
    options.action.onClick()
    expect(mocks.openProjectPagesTab).toHaveBeenCalledWith(
      target.worktreeId,
      'repo:repo-1',
      'page-1'
    )
  })
})
