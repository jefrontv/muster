// Emmet abbreviations (https://emmet.io) as Monaco completions, the way VS Code offers them.
import { emmetCSS, emmetHTML, emmetJSX } from 'emmet-monaco-es'
import type * as Monaco from 'monaco-editor'

const MARKUP_LANGUAGES = ['html', 'php', 'handlebars', 'razor', 'twig', 'liquid']
const STYLESHEET_LANGUAGES = ['css', 'scss', 'sass', 'less']
const JSX_LANGUAGES = ['javascript', 'typescript']
const JSX_FILE = /\.[jt]sx$/i
// TextMate tokens carry no Monarch names, so Emmet reads Monaco's comment/string token types.
const EMMET_OPTIONS = { tokenizer: 'standard' } as const

let disposeEmmet: (() => void) | null = null

// .ts/.js share their language ids with .tsx/.jsx, so JSX abbreviations are gated on the file name.
function jsxFilesOnly(monaco: typeof Monaco): typeof Monaco {
  const register = monaco.languages.registerCompletionItemProvider
  return {
    ...monaco,
    languages: {
      ...monaco.languages,
      registerCompletionItemProvider: (language, provider) =>
        register(language, {
          ...provider,
          provideCompletionItems: (model, position, context, token) =>
            JSX_FILE.test(model.uri.path)
              ? provider.provideCompletionItems(model, position, context, token)
              : undefined
        })
    }
  }
}

/** Idempotent; Emmet registers per language, so this covers every editor at once. */
export function syncMonacoEmmet(monaco: typeof Monaco, enabled: boolean): void {
  if (enabled && !disposeEmmet) {
    const disposers = [
      emmetHTML(monaco, MARKUP_LANGUAGES, EMMET_OPTIONS),
      emmetCSS(monaco, STYLESHEET_LANGUAGES, EMMET_OPTIONS),
      emmetJSX(jsxFilesOnly(monaco), JSX_LANGUAGES, EMMET_OPTIONS)
    ]
    disposeEmmet = () => disposers.forEach((dispose) => dispose())
  } else if (!enabled && disposeEmmet) {
    disposeEmmet()
    disposeEmmet = null
  }
}
