import { describe, expect, it, vi } from 'vitest'
import { findLighthouseBrowser } from './lighthouse-browser-path'
import { lighthouseWorkerEntryPath } from './lighthouse-engine'
import {
  lighthouseCategoriesToRun,
  lighthouseFlags,
  lighthousePhaseForStatus,
  lighthouseRuntimeErrorMessage,
  normalizeLighthouseUrl
} from './lighthouse-run-settings'

vi.mock('electron', () => ({ app: {}, utilityProcess: {} }))

describe('normalizeLighthouseUrl', () => {
  it('accepts http(s) and adds https:// when missing', () => {
    expect(normalizeLighthouseUrl(' https://example.com ')).toBe('https://example.com/')
    expect(normalizeLighthouseUrl('example.com/shop')).toBe('https://example.com/shop')
    expect(normalizeLighthouseUrl('localhost:3000')).toBe('https://localhost:3000/')
    expect(normalizeLighthouseUrl('http://127.0.0.1:8080/a')).toBe('http://127.0.0.1:8080/a')
  })

  it('rejects other schemes and junk', () => {
    expect(normalizeLighthouseUrl('file:///etc/passwd')).toBeNull()
    expect(normalizeLighthouseUrl('javascript:alert(1)')).toBeNull()
    expect(normalizeLighthouseUrl('ftp://example.com')).toBeNull()
    expect(normalizeLighthouseUrl('   ')).toBeNull()
  })
})

describe('flags and phases', () => {
  it('runs only the requested known categories, all four when none are valid', () => {
    expect(lighthouseCategoriesToRun(['seo', 'performance', 'pwa'])).toEqual(['performance', 'seo'])
    expect(lighthouseCategoriesToRun([])).toHaveLength(4)
    expect(
      lighthouseFlags({ url: 'https://a.com', device: 'desktop', categories: ['seo'] }, 9222)
    ).toMatchObject({ port: 9222, output: ['json', 'html'], onlyCategories: ['seo'] })
  })

  it('maps Lighthouse status lines to phases', () => {
    expect(lighthousePhaseForStatus('Navigating to about:blank')).toBeNull()
    expect(lighthousePhaseForStatus('Navigating to https://example.com/')).toBe('loading')
    expect(lighthousePhaseForStatus('Auditing: Speed Index')).toBe('auditing')
    expect(lighthousePhaseForStatus('Getting artifact: Trace')).toBeNull()
  })

  it('turns runtime error codes into readable messages', () => {
    expect(lighthouseRuntimeErrorMessage({ code: 'DNS_FAILURE', message: 'raw' })).toMatch(
      /Could not find that site/
    )
    expect(lighthouseRuntimeErrorMessage({ code: 'OTHER', message: 'Raw text' })).toBe('Raw text')
  })
})

describe('findLighthouseBrowser', () => {
  it('prefers CHROME_PATH, then chrome-launcher, then other Chromium browsers', () => {
    const exists = (path: string) => !path.includes('missing')
    expect(
      findLighthouseBrowser({
        platform: 'darwin',
        env: { CHROME_PATH: '/custom/chrome' },
        launcherInstalls: ['/Applications/Google Chrome.app/x'],
        exists
      })
    ).toBe('/custom/chrome')
    expect(
      findLighthouseBrowser({
        platform: 'linux',
        env: {},
        launcherInstalls: ['/missing/chrome'],
        exists: (path) => path === '/usr/bin/microsoft-edge'
      })
    ).toBe('/usr/bin/microsoft-edge')
    expect(
      findLighthouseBrowser({
        platform: 'linux',
        env: {},
        launcherInstalls: [],
        exists: () => false
      })
    ).toBeNull()
  })

  it('finds Edge under Program Files on Windows', () => {
    const found = findLighthouseBrowser({
      platform: 'win32',
      env: { PROGRAMFILES: 'C:\\Program Files' },
      launcherInstalls: [],
      exists: (path) => path.includes('msedge.exe')
    })
    expect(found).toMatch(/Microsoft.Edge.Application.msedge\.exe$/)
  })
})

describe('lighthouseWorkerEntryPath', () => {
  it('finds the worker beside the bundle or under out/main', () => {
    const present = new Set(['/app/out/main/lighthouse-worker.js'])
    const exists = (path: string) => present.has(path.replaceAll('\\', '/'))
    expect(lighthouseWorkerEntryPath('/app/out/main', '/app', exists)?.replaceAll('\\', '/')).toBe(
      '/app/out/main/lighthouse-worker.js'
    )
    expect(lighthouseWorkerEntryPath('/x/y', '/app', exists)?.replaceAll('\\', '/')).toBe(
      '/app/out/main/lighthouse-worker.js'
    )
    expect(lighthouseWorkerEntryPath('/x/y', '/nope', exists)).toBeNull()
    const unpacked = (path: string) =>
      path.replaceAll('\\', '/') === '/R/app.asar.unpacked/out/main/lighthouse-worker.js'
    expect(
      lighthouseWorkerEntryPath('/R/app.asar/out/main', '/R/app.asar', unpacked)?.replaceAll(
        '\\',
        '/'
      )
    ).toBe('/R/app.asar.unpacked/out/main/lighthouse-worker.js')
  })
})
