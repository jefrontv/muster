// @vitest-environment happy-dom

import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Toaster } from './sonner'

vi.mock('@/store', () => ({
  useAppStore: (select: (s: { settings: { theme: string } }) => unknown) =>
    select({ settings: { theme: 'light' } })
}))

let container: HTMLDivElement
let root: Root

async function flushToasts(): Promise<void> {
  // Sonner adds toasts on a timeout and measures heights in effects.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20))
  })
}

function toastItems(): HTMLLIElement[] {
  return Array.from(container.querySelectorAll<HTMLLIElement>('[data-sonner-toast]'))
}

beforeEach(async () => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => {
    root.render(<Toaster closeButton toastOptions={{ className: 'font-sans text-sm' }} />)
  })
})

afterEach(async () => {
  await act(async () => {
    toast.dismiss()
    root.unmount()
  })
  container.remove()
})

describe('Toaster', () => {
  it('renders plain toasts as an ActionToast-style card', async () => {
    toast.info('Terminal clipboard write blocked', {
      description: 'Enable TUI clipboard writes in Terminal settings.',
      action: { label: 'Open setting', onClick: () => {} }
    })
    await flushToasts()

    const [item] = toastItems()
    expect(item.dataset.styled).toBe('true')
    expect(item.className).toContain('font-sans')
    expect(item.className).toContain('data-[styled=true]:!p-3')
    expect(item.querySelector('[data-icon] [data-toast-tone="info"]')).not.toBeNull()
    expect(item.querySelector('[data-description]')?.className).toContain('!text-muted-foreground')
    expect(item.querySelector('[data-action]')?.className).toContain('!bg-primary')
    expect(item.querySelector('[data-close-button]')?.className).toContain('!order-last')
  })

  it('maps each toast type to its status tone', async () => {
    toast.success('Saved')
    toast.error('Failed')
    toast.warning('Careful')
    await flushToasts()

    const tones = toastItems().map((item) =>
      item.querySelector('[data-toast-tone]')?.getAttribute('data-toast-tone')
    )
    expect(tones.sort()).toEqual(['attention', 'danger', 'success'])
  })

  it('leaves toast.custom cards unstyled', async () => {
    toast.custom(() => <div data-testid="custom-card">Custom</div>)
    await flushToasts()

    const [item] = toastItems()
    expect(item.dataset.styled).toBe('false')
    expect(item.querySelector('[data-testid="custom-card"]')).not.toBeNull()
    expect(item.querySelector('[data-close-button]')).toBeNull()
    expect(item.querySelector('[data-icon]')).toBeNull()
  })
})
