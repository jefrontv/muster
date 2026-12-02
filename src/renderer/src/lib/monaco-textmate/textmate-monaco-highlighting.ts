import type * as Monaco from 'monaco-editor'
import type { ThemeRegistrationAny } from 'shiki/core'

import type { EditorCustomTheme } from '../../../../shared/vscode-themes'
import { TEXTMATE_GRAMMARS, type TextMateGrammarSource } from './monaco-grammar-ids'
import { loadTextMateHighlighter, peekTextMateHighlighter } from './textmate-highlighter'
import { createTextMateTokensProvider } from './textmate-monaco-tokens'
import { textMateMonacoTheme } from './textmate-monaco-theme'

type ThemeSource = {
  shikiName: string
  load: () => Promise<ThemeRegistrationAny>
  /** Chrome colours and the Monarch rules languages without a grammar still use. */
  base: Monaco.editor.IStandaloneThemeData
  /** Changes when an imported theme is re-imported under the same name. */
  version: string
}

const darkPlus = (): Promise<ThemeRegistrationAny> =>
  import('shiki/dist/themes/dark-plus.mjs').then((module) => module.default)
const lightPlus = (): Promise<ThemeRegistrationAny> =>
  import('shiki/dist/themes/light-plus.mjs').then((module) => module.default)

function builtinSource(
  base: Monaco.editor.BuiltinTheme,
  shikiName: string,
  load: () => Promise<ThemeRegistrationAny>
): ThemeSource {
  return { shikiName, load, base: { base, inherit: true, rules: [], colors: {} }, version: '' }
}

// Monaco's own themes get VS Code's Dark+ and Light+ token colours.
const themeSources = new Map<string, ThemeSource>([
  ['vs-dark', builtinSource('vs-dark', 'dark-plus', darkPlus)],
  ['vs', builtinSource('vs', 'light-plus', lightPlus)],
  ['hc-black', builtinSource('hc-black', 'dark-plus', darkPlus)],
  ['hc-light', builtinSource('hc-light', 'light-plus', lightPlus)]
])
const loadedThemeVersions = new Map<string, string>()
const providers = new Map<string, Monaco.languages.TokensProvider>()

let monacoInstance: typeof Monaco | undefined
let originalSetTheme: ((themeName: string) => void) | undefined
let requestedTheme: string | null = null
let appliedThemeKey: string | null = null
let markThemeReady: () => void = () => {}
// Grammars encode colours from the active theme, so none attaches before a theme is applied.
const themeReady = new Promise<void>((resolve) => {
  markThemeReady = resolve
})

function textMateThemeName(themeName: string): string {
  return `${themeName}-textmate`
}

/** Re-registering makes Monaco re-tokenize open models with the new colour map. */
function retokenize(monaco: typeof Monaco): void {
  for (const [languageId, provider] of providers) {
    monaco.languages.setTokensProvider(languageId, provider)
  }
}

function applyTheme(themeName: string, source: ThemeSource): boolean {
  const monaco = monacoInstance
  const highlighter = peekTextMateHighlighter()
  if (!monaco || !originalSetTheme || !highlighter) {
    return false
  }
  const key = `${themeName}@${source.version}`
  const derivedName = textMateThemeName(themeName)
  if (appliedThemeKey !== key) {
    const { colorMap } = highlighter.setTheme(source.shikiName)
    monaco.editor.defineTheme(derivedName, textMateMonacoTheme(source.base, colorMap))
    appliedThemeKey = key
    originalSetTheme(derivedName)
    retokenize(monaco)
    markThemeReady()
    return true
  }
  originalSetTheme(derivedName)
  return true
}

async function prepareTheme(source: ThemeSource): Promise<void> {
  const highlighter = await loadTextMateHighlighter()
  if (loadedThemeVersions.get(source.shikiName) === source.version) {
    return
  }
  await highlighter.loadTheme(await source.load())
  loadedThemeVersions.set(source.shikiName, source.version)
}

function setTheme(themeName: string): void {
  requestedTheme = themeName
  const source = themeSources.get(themeName)
  if (!source) {
    originalSetTheme?.(themeName)
    return
  }
  if (loadedThemeVersions.get(source.shikiName) === source.version) {
    try {
      if (applyTheme(themeName, source)) {
        return
      }
    } catch (error) {
      console.warn(`[textmate] theme ${themeName} keeps Monarch colours`, error)
      originalSetTheme?.(themeName)
      return
    }
  }
  // Nothing TextMate-coloured on screen yet: show the plain theme while this one loads.
  if (appliedThemeKey === null) {
    originalSetTheme?.(themeName)
  }
  prepareTheme(source).then(
    () => {
      if (requestedTheme === themeName) {
        setTheme(themeName)
      }
    },
    (error) => {
      console.warn(`[textmate] theme ${themeName} failed to load`, error)
      if (requestedTheme === themeName) {
        originalSetTheme?.(themeName)
      }
    }
  )
}

async function attachGrammar(languageId: string, grammar: TextMateGrammarSource): Promise<void> {
  try {
    const [highlighter, { default: registrations }] = await Promise.all([
      loadTextMateHighlighter(),
      grammar.load()
    ])
    await highlighter.loadLanguage(...registrations)
    await themeReady
    const provider = createTextMateTokensProvider(highlighter.getLanguage(grammar.name))
    providers.set(languageId, provider)
    monacoInstance?.languages.setTokensProvider(languageId, provider)
  } catch (error) {
    // Monarch stays registered, so the language keeps its old highlighting.
    console.warn(`[textmate] ${languageId} keeps Monarch highlighting`, error)
  }
}

/**
 * Imported VS Code themes, loaded into shiki from their own token colours. `base` is the Monaco
 * definition `registerEditorThemes` already gave Monaco under `themeName`.
 */
export function registerTextMateTheme(
  themeName: string,
  theme: EditorCustomTheme,
  base: Monaco.editor.IStandaloneThemeData
): void {
  themeSources.set(themeName, {
    shikiName: themeName,
    load: async () => ({
      name: themeName,
      type: theme.mode,
      colors: theme.editorColors,
      tokenColors: theme.tokenColors
    }),
    base,
    version: theme.importedAt
  })
  if (requestedTheme === themeName) {
    setTheme(themeName)
  }
}

/**
 * Swaps Monarch for TextMate grammars, one language at a time as models open, and routes
 * `monaco.editor.setTheme` through shiki so token colours come from the theme's own scope rules.
 */
export function installTextMateHighlighting(monaco: typeof Monaco): void {
  if (monacoInstance) {
    return
  }
  monacoInstance = monaco
  originalSetTheme = monaco.editor.setTheme.bind(monaco.editor)
  monaco.editor.setTheme = setTheme

  const known = new Set(monaco.languages.getLanguages().map((language) => language.id))
  for (const [languageId, grammar] of Object.entries(TEXTMATE_GRAMMARS)) {
    // Ids language detection hands out that Monaco has no tokenizer for, e.g. makefile.
    if (!known.has(languageId)) {
      monaco.languages.register({ id: languageId })
    }
    monaco.languages.onLanguage(languageId, () => void attachGrammar(languageId, grammar))
  }
}
