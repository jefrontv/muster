import { createHighlighterCore, type HighlighterCore } from 'shiki/core'
import { createOnigurumaEngine } from 'shiki/engine/oniguruma'

let highlighterPromise: Promise<HighlighterCore> | undefined
let highlighter: HighlighterCore | undefined

/** One highlighter for every editor, created empty; grammars and themes load on first use. */
export function loadTextMateHighlighter(): Promise<HighlighterCore> {
  highlighterPromise ??= createHighlighterCore({
    themes: [],
    langs: [],
    // Why: the inlined wasm module needs no fetch, which packaged builds cannot do over file://.
    engine: createOnigurumaEngine(import('shiki/wasm'))
  }).then((created) => {
    highlighter = created
    return created
  })
  return highlighterPromise
}

/** The highlighter once it has loaded, so theme switches can apply synchronously. */
export function peekTextMateHighlighter(): HighlighterCore | undefined {
  return highlighter
}
