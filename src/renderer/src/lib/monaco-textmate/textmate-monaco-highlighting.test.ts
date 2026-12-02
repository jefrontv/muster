import { beforeEach, describe, expect, it, vi } from 'vitest'

const highlighter = {
  loadTheme: vi.fn(async () => {}),
  loadLanguage: vi.fn(async () => {}),
  setTheme: vi.fn((name: string) => ({
    theme: { name },
    colorMap: name === 'light-plus' ? [undefined, '#000000'] : [undefined, '#d4d4d4', '#569cd6']
  })),
  getLanguage: vi.fn(() => ({ tokenizeLine2: vi.fn() }))
}
let highlighterReady = false

vi.mock('./textmate-highlighter', () => ({
  loadTextMateHighlighter: vi.fn(async () => {
    highlighterReady = true
    return highlighter
  }),
  peekTextMateHighlighter: () => (highlighterReady ? highlighter : undefined)
}))

vi.mock('shiki/dist/themes/dark-plus.mjs', () => ({ default: { name: 'dark-plus' } }))
vi.mock('shiki/dist/themes/light-plus.mjs', () => ({ default: { name: 'light-plus' } }))

vi.mock('./monaco-grammar-ids', () => ({
  TEXTMATE_GRAMMARS: {
    typescript: { name: 'tsx', load: async () => ({ default: [{ name: 'tsx' }] }) },
    makefile: {
      name: 'make',
      load: async () => {
        throw new Error('chunk failed')
      }
    }
  }
}))

function createMonaco() {
  const languageListeners = new Map<string, () => void>()
  const setTheme = vi.fn()
  const monaco = {
    editor: { setTheme, defineTheme: vi.fn() },
    languages: {
      getLanguages: () => [{ id: 'typescript' }],
      register: vi.fn(),
      onLanguage: vi.fn((id: string, listener: () => void) => languageListeners.set(id, listener)),
      setTokensProvider: vi.fn()
    }
  }
  return { monaco, rawSetTheme: setTheme, open: (id: string) => languageListeners.get(id)?.() }
}

async function settle(): Promise<void> {
  for (let index = 0; index < 10; index += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
}

async function install() {
  const module = await import('./textmate-monaco-highlighting')
  const fake = createMonaco()
  module.installTextMateHighlighting(fake.monaco as never)
  return { ...fake, module }
}

describe('installTextMateHighlighting', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
    highlighterReady = false
  })

  it('registers ids Monaco does not know and waits for a model before loading', async () => {
    const { monaco } = await install()

    expect(monaco.languages.register).toHaveBeenCalledWith({ id: 'makefile' })
    expect(monaco.languages.register).not.toHaveBeenCalledWith({ id: 'typescript' })
    expect(highlighter.loadLanguage).not.toHaveBeenCalled()
  })

  it('applies Dark+ colours to vs-dark under a derived theme name', async () => {
    const { monaco, rawSetTheme } = await install()

    monaco.editor.setTheme('vs-dark')
    expect(rawSetTheme).toHaveBeenLastCalledWith('vs-dark')
    await settle()

    expect(highlighter.setTheme).toHaveBeenCalledWith('dark-plus')
    expect(monaco.editor.defineTheme).toHaveBeenCalledWith(
      'vs-dark-textmate',
      expect.objectContaining({
        base: 'vs-dark',
        rules: expect.arrayContaining([{ token: 'tm2', foreground: '569cd6' }])
      })
    )
    expect(rawSetTheme).toHaveBeenLastCalledWith('vs-dark-textmate')
  })

  it('attaches a grammar once a theme is applied and re-tokenizes on a theme switch', async () => {
    const { monaco, open } = await install()

    open('typescript')
    await settle()
    expect(monaco.languages.setTokensProvider).not.toHaveBeenCalled()

    monaco.editor.setTheme('vs-dark')
    await settle()
    expect(monaco.languages.setTokensProvider).toHaveBeenCalledTimes(1)
    expect(highlighter.getLanguage).toHaveBeenCalledWith('tsx')

    monaco.editor.setTheme('vs')
    await settle()
    expect(highlighter.setTheme).toHaveBeenLastCalledWith('light-plus')
    expect(monaco.languages.setTokensProvider).toHaveBeenCalledTimes(2)
  })

  it('does not redefine the theme when an editor asks for the active one again', async () => {
    const { monaco } = await install()
    monaco.editor.setTheme('vs-dark')
    await settle()

    monaco.editor.setTheme('vs-dark')

    expect(monaco.editor.defineTheme).toHaveBeenCalledTimes(1)
  })

  it('keeps Monarch when a grammar fails to load', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { monaco, open } = await install()
    monaco.editor.setTheme('vs-dark')
    await settle()

    open('makefile')
    await settle()

    expect(monaco.languages.setTokensProvider).not.toHaveBeenCalled()
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })

  it('loads imported themes from their own token colours', async () => {
    const { monaco, module } = await install()
    const base = {
      base: 'vs-dark' as const,
      inherit: true,
      rules: [],
      colors: { 'editor.background': '#111111' }
    }
    module.registerTextMateTheme(
      'muster-mono',
      {
        id: 'mono',
        mode: 'dark',
        importedAt: '1',
        editorColors: { 'editor.foreground': '#cccccc' },
        tokenColors: [{ scope: 'keyword', settings: { foreground: '#ff0000' } }]
      } as never,
      base
    )

    monaco.editor.setTheme('muster-mono')
    await settle()

    expect(highlighter.loadTheme).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'muster-mono', type: 'dark' })
    )
    expect(monaco.editor.defineTheme).toHaveBeenCalledWith(
      'muster-mono-textmate',
      expect.objectContaining({ colors: { 'editor.background': '#111111' } })
    )
  })

  it('passes unknown theme names straight to Monaco', async () => {
    const { monaco, rawSetTheme } = await install()

    monaco.editor.setTheme('something-else')

    expect(rawSetTheme).toHaveBeenCalledWith('something-else')
    expect(highlighter.setTheme).not.toHaveBeenCalled()
  })
})
