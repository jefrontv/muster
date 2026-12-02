# Accurate syntax highlighting in the code editor (TextMate grammars)

## Problem

Imported VS Code themes look flat and wrong in Muster's editor. Monaco's built-in Monarch tokenizers emit about 8 token kinds, while VS Code themes are written against TextMate scopes. `src/shared/vscode-theme-to-monaco.ts` squeezes a theme's scope rules onto those 8 kinds, so with Monokai Dimmed (checked live in the dev app):

- every capitalised name (`ChildProcess`, `MAX_MS`, `ComSpec`) is `type.identifier` and turns the class colour, dark red `#9b0000`;
- function names and calls are plain `identifier`, the same blue as every variable, so the theme's function orange never shows;
- primitive types (`string`, `boolean`) are `keyword` and turn keyword grey.

## Approach

Tokenize with the same TextMate grammars VS Code uses, through shiki (MIT, v4.6.0), and colour each token from the theme's full scope match. Shiki supplies the grammars, the Oniguruma engine and the theme matcher. Muster keeps its own Monaco token provider instead of `@shikijs/monaco`, whose tokenizer state never compares equal, which makes Monaco re-tokenize to the end of the file on every keystroke.

How colours reach Monaco: shiki resolves each token to an index in the active theme's colour map. Muster defines the Monaco theme with one rule per colour-map entry (token names like `tm7`, plus font-style variants), and the token provider emits those names. Monaco then paints exactly the colour the theme chose, with no scope-to-token guessing.

Default look: with no imported theme, the editor uses shiki's `dark-plus` / `light-plus` (VS Code's Dark+ and Light+) instead of Monaco's `vs-dark` / `vs`. Everyone sees a small change in default colours; it matches VS Code more closely.

## Steps

1. **Dependencies.** Add `shiki` (core, `@shikijs/langs`, `@shikijs/themes`, Oniguruma engine and wasm), imported per language so Vite splits each grammar into its own chunk. Remove `vscode-textmate` and `vscode-oniguruma` once Nim moves over (step 4).
2. **New module `src/renderer/src/lib/monaco-textmate/`.**
   - `textmate-highlighter.ts`: one shiki highlighter, created empty; loads a grammar or theme on first use.
   - `monaco-grammar-ids.ts`: Monaco language id → shiki grammar. `typescript` uses the `tsx` grammar and `javascript` uses `jsx`, because Monaco gives .ts/.tsx (and .js/.jsx) one id each. Includes html, css, scss, less, php, json/jsonc, markdown, yaml, python, shell, sql, twig, liquid, handlebars, xml, vue, svelte, astro, nim and the common back-end languages.
   - `textmate-monaco-tokens.ts`: the token provider. Real `equals` on the rule stack, a 20,000-character line cap and a 500 ms per-line time limit (Monaco's own defaults), colour-index token names.
   - `textmate-monaco-theme.ts`: builds the Monaco theme from shiki's colour map, plus the editor chrome colours through the existing `monacoColors` filter.
3. **Wiring.** `monaco-setup.ts` registers `monaco.languages.onLanguage` for each mapped id: the grammar loads when the first model in that language opens, then replaces the Monarch tokenizer. Monarch stays as the instant fallback while a grammar loads, and permanently if it fails to load. `editor-theme.ts` loads imported themes into shiki from their stored `tokenColors` and `editorColors`; a theme switch updates the colour map and redefines the Monaco theme before Monaco applies it.
4. **Nim.** Move to the shiki grammar and delete `textmate-token-provider.ts`, `textmate-language-registration.ts`, the bundled `nim.tmLanguage.json` and their tests.
5. **Emmet.** Switch `emmet-monaco-es` to `{ tokenizer: 'standard' }`, its documented mode for shiki-highlighted editors. If abbreviation detection breaks with plain (non-encoded) tokens, keep Emmet working by limiting it to positions outside strings and comments using the TextMate scopes.
6. **Converter cleanup.** `vscode-theme-to-monaco.ts` keeps the chrome colours (`monacoColors`); the Monarch token table stays only for the fallback path.
7. **Tests.** Unit tests for the grammar map, the colour-map theme rules, state equality and the fallback when a grammar fails to load.

## Verification

1. Same file in Muster and VS Code with Monokai Dimmed, screenshots side by side: function calls orange, constants and types matching VS Code.
2. Switch themes while a file is open: dark imported, light imported, default dark and light.
3. Diff viewer, combined diff, notebook viewer and code excerpts all take the new colours.
4. Performance: typing in a 5,000-line TS file stays smooth; a minified one-line bundle opens without freezing the window; first-open grammar load time per language.
5. Emmet still expands in HTML, PHP, CSS and .tsx.
6. Vue, Svelte, Astro, PHP and Nim files highlight correctly.
7. Bundle size before and after, initial chunk and per-grammar chunks.

## Scope and limits

- Renderer only. No main-process, SSH, WSL or Git changes; remote and folder workspaces behave the same as local.
- Rich Markdown code blocks (lowlight) are out of scope.
- Semantic highlighting (colours from a language server) is out of scope; VS Code without a language server looks the same as this.

## Estimate

About 1.5 days: 1 day to build, half a day for verification and the performance pass.
