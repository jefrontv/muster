import { beforeEach, describe, expect, it, vi } from 'vitest'

const bundles = {
  isBundledExtensionInstalled: vi.fn(() => true),
  isInstalledBundledExtensionCurrent: vi.fn(() => true),
  installBundledExtension: vi.fn(() => ({ ok: true, path: '/ext' })),
  writeWordPressLoginConfig: vi.fn(() => 'unchanged')
}
const reload = vi.fn(async () => [])
vi.mock('./browser-extension-bundles', () => ({ BUNDLED_EXTENSIONS: [], ...bundles }))
vi.mock('./browser-extension-secret-store', () => ({ readExtensionSecret: () => 'pw' }))
vi.mock('./browser-extension-service', () => ({
  getBrowserExtensionSettings: () => ({ listPartitions: () => ['persist:a'] }),
  reloadBrowserExtensionsEverywhere: reload
}))

const { registerWordPressLoginSettingsBridge, syncInstalledWordPressLogin } =
  await import('./bundled-extension-service')

describe('syncInstalledWordPressLogin', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    registerWordPressLoginSettingsBridge({
      getUsername: () => 'admin',
      getAutoLogin: () => true,
      getHosts: () => ['acme.local'],
      setConfig: () => undefined
    })
  })

  it('writes the current site hosts and leaves open tabs alone when nothing changed', async () => {
    await syncInstalledWordPressLogin()
    expect(bundles.writeWordPressLoginConfig).toHaveBeenCalledWith({
      username: 'admin',
      password: 'pw',
      autoLogin: true,
      hosts: ['acme.local']
    })
    expect(bundles.installBundledExtension).not.toHaveBeenCalled()
    expect(reload).not.toHaveBeenCalled()
  })

  it('replaces the script of a copy installed before the host check', async () => {
    bundles.isInstalledBundledExtensionCurrent.mockReturnValueOnce(false)
    await syncInstalledWordPressLogin()
    expect(bundles.installBundledExtension).toHaveBeenCalledTimes(1)
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('does nothing when the extension is not installed', async () => {
    bundles.isBundledExtensionInstalled.mockReturnValueOnce(false)
    await syncInstalledWordPressLogin()
    expect(bundles.writeWordPressLoginConfig).not.toHaveBeenCalled()
  })
})
