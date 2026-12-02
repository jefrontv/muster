// @vitest-environment happy-dom

import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { LighthouseProgressEvent } from '../../../../shared/lighthouse-api-types'
import type { LighthouseNote, LighthouseRunRecord } from '../../../../shared/lighthouse-types'
import type { ProjectToolDataChange } from '../../../../shared/project-tool-data-types'
import {
  SAMPLE_NOTES,
  SAMPLE_OVERVIEW,
  SAMPLE_RUN
} from '../../../../shared/lighthouse-export-fixture'

const WORKTREE_ID = 'repo-1::/work/acme'
const PROJECT_ID = 'repo:repo-1'

const mocks = vi.hoisted(() => ({
  state: {} as Record<string, unknown>,
  runs: [] as LighthouseRunRecord[],
  notes: [] as LighthouseNote[],
  changeListeners: [] as ((change: ProjectToolDataChange) => void)[],
  progressListeners: [] as ((event: LighthouseProgressEvent) => void)[]
}))

vi.mock('@/store', () => {
  const useAppStore = (selector: (state: Record<string, unknown>) => unknown) =>
    selector(mocks.state)
  useAppStore.getState = () => mocks.state
  return { useAppStore }
})
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

import LighthouseTab from './LighthouseTab'

const api = {
  projectToolData: {
    list: vi.fn(async (_projectId: string, collection: string) => ({
      ok: true,
      value: collection === 'lighthouse-runs' ? mocks.runs : mocks.notes
    })),
    get: vi.fn(async () => ({ ok: true, value: null })),
    save: vi.fn(async (_p: string, _c: string, record: object) => ({
      ok: true,
      value: { id: 'saved', ...record }
    })),
    delete: vi.fn(async () => ({ ok: true, value: true })),
    onChanged: vi.fn((callback: (change: ProjectToolDataChange) => void) => {
      mocks.changeListeners.push(callback)
      return () => undefined
    })
  },
  lighthouse: {
    start: vi.fn(async (input: { url: string }) => ({
      ok: true,
      value: { ...SAMPLE_RUN, id: 'run-new', url: input.url, status: 'running' }
    })),
    cancel: vi.fn(async () => undefined),
    overview: vi.fn(async () => ({ ok: true, value: SAMPLE_OVERVIEW })),
    audit: vi.fn(async (_p: string, _r: string, auditId: string) => ({
      ok: true,
      value: {
        ...SAMPLE_OVERVIEW.audits.find((audit) => audit.id === auditId)!,
        columns: [{ key: 'url', label: 'URL', valueType: 'url' }],
        items: [{ cells: { url: 'https://example.com/style.css' } }],
        omittedItems: 0
      }
    })),
    reportPath: vi.fn(),
    saveReportToProject: vi.fn(),
    onProgress: vi.fn((callback: (event: LighthouseProgressEvent) => void) => {
      mocks.progressListeners.push(callback)
      return () => undefined
    })
  }
}

let root: Root
let container: HTMLDivElement
const updateProjectToolTab = vi.fn()

async function render(props: { runId?: string; url?: string } = {}): Promise<void> {
  await act(async () => {
    root.render(<LighthouseTab fileId="file-1" worktreeId={WORKTREE_ID} {...props} />)
  })
  await act(async () => {
    await Promise.resolve()
  })
}

const text = (): string => container.textContent ?? ''

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  mocks.runs = [SAMPLE_RUN]
  mocks.notes = []
  mocks.changeListeners = []
  mocks.progressListeners = []
  mocks.state = {
    repos: [{ id: 'repo-1' }],
    folderWorkspaces: [],
    worktreesByRepo: { 'repo-1': [{ id: WORKTREE_ID, path: '/work/acme' }] },
    sites: [
      {
        site: {
          path: '/work/acme',
          repoId: 'repo-1',
          localDomain: 'acme.local',
          activeEnvironment: 'dev',
          environments: { dev: { liveDomain: 'dev.acme.com', liveDomainProtocol: 'https' } }
        }
      }
    ],
    fetchSites: vi.fn(),
    updateProjectToolTab
  }
  Object.assign(window, { api })
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  document.body.replaceChildren()
  vi.clearAllMocks()
})

describe('LighthouseTab', () => {
  it('prefills the site URL and starts a run that the tab then points at', async () => {
    await render()
    const input = container.querySelector('input')
    expect(input?.value).toBe('https://dev.acme.com')
    expect(text()).toContain('Recent tests')

    await act(async () => {
      container.querySelector<HTMLButtonElement>('button[type="submit"]')!.click()
    })

    expect(api.lighthouse.start).toHaveBeenCalledWith({
      url: 'https://dev.acme.com/',
      device: 'mobile',
      categories: ['performance', 'accessibility', 'best-practices', 'seo'],
      projectId: PROJECT_ID
    })
    expect(updateProjectToolTab).toHaveBeenCalledWith('file-1', {
      runId: 'run-new',
      url: 'https://dev.acme.com/',
      label: 'Lighthouse: dev.acme.com'
    })
  })

  it('shows live progress for a running run and cancels it', async () => {
    mocks.runs = [{ ...SAMPLE_RUN, status: 'running', metrics: null }]
    await render({ runId: SAMPLE_RUN.id })
    expect(text()).toContain('Running Lighthouse')

    await act(async () => {
      for (const listener of mocks.progressListeners) {
        listener({
          projectId: PROJECT_ID,
          runId: SAMPLE_RUN.id,
          phase: 'auditing',
          message: 'Auditing the page'
        })
      }
    })
    expect(text()).toContain('Auditing the page')

    const cancel = [...container.querySelectorAll('button')].find((b) => b.textContent === 'Cancel')
    await act(async () => cancel!.click())
    expect(api.lighthouse.cancel).toHaveBeenCalledWith(PROJECT_ID, SAMPLE_RUN.id)
  })

  it('shows the error for a failed run and retries with the same options', async () => {
    mocks.runs = [{ ...SAMPLE_RUN, status: 'failed', error: 'net::ERR_NAME_NOT_RESOLVED' }]
    await render({ runId: SAMPLE_RUN.id })
    expect(text()).toContain('net::ERR_NAME_NOT_RESOLVED')

    const retry = [...container.querySelectorAll('button')].find((b) => b.textContent === 'Retry')
    await act(async () => retry!.click())
    expect(api.lighthouse.start).toHaveBeenCalledWith({
      url: SAMPLE_RUN.url,
      device: SAMPLE_RUN.device,
      categories: SAMPLE_RUN.categories,
      projectId: PROJECT_ID
    })
  })

  it('renders the overview and picks up agent notes as they are written', async () => {
    await render({ runId: SAMPLE_RUN.id })
    expect(container.querySelector('[data-testid="lighthouse-overview"]')).not.toBeNull()
    expect(text()).toContain('Eliminate render-blocking resources')
    expect(container.querySelectorAll('[data-testid="lighthouse-gauge"]')).toHaveLength(4)
    expect(container.querySelector('[data-testid="lighthouse-electron-warning"]')).toBeNull()

    mocks.notes = SAMPLE_NOTES
    await act(async () => {
      for (const listener of mocks.changeListeners) {
        listener({
          projectId: PROJECT_ID,
          collection: 'lighthouse-notes',
          id: 'note-4',
          kind: 'saved'
        })
      }
    })
    await act(async () => {
      await Promise.resolve()
    })
    expect(text()).toContain('Tested on staging.')
    expect(text()).not.toContain('Old run note.')
  })

  it('fetches audit details when an audit row opens', async () => {
    await render({ runId: SAMPLE_RUN.id })
    const row = container.querySelector(
      '[data-testid="lighthouse-audit"][data-audit-id="document-title"] button'
    ) as HTMLButtonElement
    await act(async () => row.click())
    await act(async () => {
      await Promise.resolve()
    })
    expect(api.lighthouse.audit).toHaveBeenCalledWith(PROJECT_ID, SAMPLE_RUN.id, 'document-title')
    expect(text()).toContain('https://example.com/style.css')
  })

  it('warns when the run used the Electron fallback', async () => {
    mocks.runs = [{ ...SAMPLE_RUN, browser: 'electron' }]
    api.lighthouse.overview.mockResolvedValueOnce({
      ok: true,
      value: { ...SAMPLE_OVERVIEW, run: { ...SAMPLE_RUN, browser: 'electron' } }
    })
    await render({ runId: SAMPLE_RUN.id })
    expect(container.querySelector('[data-testid="lighthouse-electron-warning"]')).not.toBeNull()
  })
})
