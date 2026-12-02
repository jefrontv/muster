import { beforeEach, describe, expect, it, vi } from 'vitest'

const calls = vi.hoisted(() => ({ jsxMonaco: null as unknown, disposed: 0 }))

vi.mock('emmet-monaco-es', () => ({
  emmetHTML: vi.fn(() => () => calls.disposed++),
  emmetCSS: vi.fn(() => () => calls.disposed++),
  emmetJSX: vi.fn((monaco: unknown) => {
    calls.jsxMonaco = monaco
    return () => calls.disposed++
  })
}))

import { emmetHTML } from 'emmet-monaco-es'
import { syncMonacoEmmet } from './monaco-emmet'

type Provider = { provideCompletionItems: (...args: unknown[]) => unknown }

function fakeMonaco(): { monaco: never; registered: Provider[] } {
  const registered: Provider[] = []
  const monaco = {
    languages: {
      registerCompletionItemProvider: (_language: string, provider: Provider) => {
        registered.push(provider)
        return { dispose: () => {} }
      }
    }
  }
  return { monaco: monaco as never, registered }
}

const model = (path: string): unknown => ({ uri: { path } })

describe('syncMonacoEmmet', () => {
  beforeEach(() => {
    calls.disposed = 0
    vi.mocked(emmetHTML).mockClear()
  })

  it('offers JSX abbreviations in .tsx/.jsx files only', () => {
    const { monaco, registered } = fakeMonaco()
    syncMonacoEmmet(monaco, true)
    const jsx = calls.jsxMonaco as {
      languages: {
        registerCompletionItemProvider: (language: string, provider: Provider) => unknown
      }
    }
    const inner = vi.fn(() => ({ suggestions: ['div'] }))
    jsx.languages.registerCompletionItemProvider('typescript', { provideCompletionItems: inner })
    const wrapped = registered[0]
    expect(wrapped.provideCompletionItems(model('/src/App.tsx'), 1, 2, 3)).toEqual({
      suggestions: ['div']
    })
    expect(wrapped.provideCompletionItems(model('/src/view.jsx'))).toBeTruthy()
    expect(wrapped.provideCompletionItems(model('/src/util.ts'))).toBeUndefined()
    expect(inner).toHaveBeenCalledTimes(2)
    syncMonacoEmmet(monaco, false)
  })

  it('registers once and disposes everything when turned off', () => {
    const { monaco } = fakeMonaco()
    syncMonacoEmmet(monaco, true)
    syncMonacoEmmet(monaco, true)
    expect(emmetHTML).toHaveBeenCalledTimes(1)
    syncMonacoEmmet(monaco, false)
    expect(calls.disposed).toBe(3)
    syncMonacoEmmet(monaco, false)
    expect(calls.disposed).toBe(3)
  })
})
