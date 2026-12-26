import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const sync = vi.fn(async () => undefined)
vi.mock('./bundled-extension-service', () => ({
  registerWordPressLoginSettingsBridge: vi.fn(),
  syncInstalledWordPressLogin: () => sync()
}))

const { keepWordPressLoginHostsCurrent } = await import('./wordpress-login-host-sync')

function fakeStore() {
  const listeners = new Set<() => void>()
  return {
    listeners,
    onSitesChanged: (listener: () => void) => {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    }
  }
}

describe('keepWordPressLoginHostsCurrent', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    sync.mockClear()
  })
  afterEach(() => vi.useRealTimers())

  it('replaces a copy from an older build at launch, before any site changes', () => {
    keepWordPressLoginHostsCurrent(fakeStore())
    expect(sync).toHaveBeenCalledTimes(1)
  })

  it('rewrites the hosts once after a burst of site saves', async () => {
    const store = fakeStore()
    keepWordPressLoginHostsCurrent(store)
    for (let index = 0; index < 5; index += 1) {
      store.listeners.forEach((listener) => listener())
    }
    await vi.advanceTimersByTimeAsync(2_000)
    expect(sync).toHaveBeenCalledTimes(2)
  })

  it('drops the previous store when registered again', () => {
    const first = fakeStore()
    keepWordPressLoginHostsCurrent(first)
    keepWordPressLoginHostsCurrent(fakeStore())
    expect(first.listeners.size).toBe(0)
  })
})
