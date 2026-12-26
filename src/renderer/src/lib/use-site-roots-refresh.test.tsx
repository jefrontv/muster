// @vitest-environment happy-dom

import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAppStore } from '@/store'
import type { SiteRootsChangedEvent } from '../../../shared/site-discovery-types'
import { FOCUS_REFRESH_COOLDOWN_MS, useSiteRootsRefresh } from './use-site-roots-refresh'

function Harness(): null {
  useSiteRootsRefresh()
  return null
}

const roots: Root[] = []

async function render(): Promise<void> {
  const container = document.createElement('div')
  const root = createRoot(container)
  roots.push(root)
  await act(async () => {
    root.render(<Harness />)
  })
}

describe('useSiteRootsRefresh', () => {
  const fetchSites = vi.fn(async () => {})
  const fetchRepos = vi.fn(async () => {})

  beforeEach(() => {
    fetchSites.mockClear()
    fetchRepos.mockClear()
    useAppStore.setState({ fetchSites, fetchRepos })
    // @ts-expect-error test harness shim for the preload bridge
    window.api = { siteRoots: { onChanged: vi.fn(() => () => {}) } }
  })

  afterEach(async () => {
    for (const root of roots.splice(0)) {
      await act(async () => {
        root.unmount()
      })
    }
  })

  it('fetches sites once on mount so site identities exist before any focus/watch trigger', async () => {
    await render()

    expect(fetchSites).toHaveBeenCalledTimes(1)
    // Why: repos already load through the app's own startup path; mount must not double-fetch them.
    expect(fetchRepos).not.toHaveBeenCalled()
  })

  describe('triggers', () => {
    let emitChanged: (event: SiteRootsChangedEvent) => void = () => {}

    beforeEach(() => {
      vi.useFakeTimers()
      const siteRoots: Pick<typeof window.api.siteRoots, 'onChanged'> = {
        onChanged: (listener) => {
          emitChanged = listener
          return () => {}
        }
      }
      window.api = { siteRoots } as typeof window.api
    })

    afterEach(() => vi.useRealTimers())

    const focus = async (thenMs: number): Promise<void> => {
      window.dispatchEvent(new Event('focus'))
      await vi.advanceTimersByTimeAsync(thenMs)
    }

    it('refetches on the first focus, then once more when the cooldown ends', async () => {
      await render()
      await focus(300)
      expect(fetchRepos).toHaveBeenCalledTimes(1)

      await focus(1000)
      await focus(1000)
      await focus(1000)
      expect(fetchRepos).toHaveBeenCalledTimes(1)

      await vi.advanceTimersByTimeAsync(FOCUS_REFRESH_COOLDOWN_MS)
      expect(fetchRepos).toHaveBeenCalledTimes(2)
    })

    it('never holds back a watcher event, which also covers the waiting focus', async () => {
      await render()
      await focus(300)
      await focus(300)
      emitChanged({} as SiteRootsChangedEvent)
      await vi.advanceTimersByTimeAsync(300)
      expect(fetchRepos).toHaveBeenCalledTimes(2)

      await vi.advanceTimersByTimeAsync(FOCUS_REFRESH_COOLDOWN_MS * 2)
      expect(fetchRepos).toHaveBeenCalledTimes(2)
    })
  })
})
