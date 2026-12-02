# Code editor: what to add after Emmet

Muster's file editor is Monaco 0.55. It started as a viewer, so the TypeScript worker runs with all diagnostics off, there is no formatter, no language server and no custom keymap. Emmet landed on 2026-12-02 (HTML, PHP, Twig, Handlebars, Liquid, CSS/SCSS/Less, and JSX in .tsx/.jsx only, with a toggle under Settings → Editor).

Ranked by value for the effort. Pick which to build; each is independent.

## 1. Quick wins from Monaco built-ins (done 2026-12-02)

Options Monaco already ships, each a one-line editor option plus a settings switch where it is a matter of taste:

- **Linked tag editing** (`linkedEditing: true`): renaming `<div>` renames its `</div>`. Off by default in Monaco; the HTML worker already provides the ranges. No setting needed.
- **Font ligatures** (`fontLigatures`): for Fira Code, JetBrains Mono and similar. Setting, default off.

Added: linked tag editing (always on) and a Font ligatures switch under Settings → Editor. Dropped: render whitespace (Monaco already shows it in selections) and indent detection (already works; `tabSize: 2` is only the fallback, checked on 4-space and tab-indented files).

Already on by default, no work needed: sticky scroll, CSS colour swatches, bracket pair colouring.

## 2. Format document with Prettier (about 1 day)

Prettier's standalone build runs in the renderer, so it works the same for local, WSL and SSH workspaces. Covers HTML, CSS, SCSS, Less, JS, TS, JSX, JSON, Markdown and YAML; `@prettier/plugin-php` adds PHP.

- Register Monaco document formatting providers, so Shift+Alt+F and the context menu "Format Document" work.
- Read the project's `.prettierrc` / `package.json#prettier` through the existing file-read IPC, so it follows each repo's style.
- Setting: format on save, default off.
- Load Prettier lazily; the parsers are large (several MB) and most sessions never format.

## 3. `.editorconfig` support (about half a day)

Apply `indent_style`, `indent_size`, `end_of_line`, `insert_final_newline` and `trim_trailing_whitespace` per file. Parse in the main process with the `editorconfig` package, reading through the same file layer the editor uses so SSH workspaces work. Pairs well with item 2.

## 4. Snippets, including efront theme snippets (about 1 day)

- Read VS Code-format `.code-snippets` / `snippets/*.json` from the workspace (`.vscode/`) and from a user folder, and register them as completion items with snippet placeholders.
- Ship an efront WordPress set: `efr_image`, `efr_render_module`, ACF `get_field` loops, module boilerplate.
- Emmet custom snippets go through `registerCustomSnippets` from the same files.

## 5. Vim keybindings (about half a day)

`monaco-vim` (around 34k weekly downloads) adds Vim mode with a status line. Opt-in setting, default off. Check its keymap does not fight Muster's own shortcuts (Cmd+P, Cmd+J) before shipping.

## Larger, later

- **Language servers** (go to definition, real diagnostics, rename across files). `monaco-languageclient` v10 requires `monaco-vscode-api`, which replaces Monaco's core services, so this is a migration, not an add-on. It also has to run the server on the workspace host for SSH. Weeks, not days.
- **AI ghost-text completions** through `registerInlineCompletionsProvider`, using a small model. Needs a cost cap, a per-project opt-in and a decision on what context leaves the machine.
- **Emmet actions**: wrap with abbreviation, balance, remove tag. `emmet-monaco-es` only provides completions; these need the `emmet` core directly.
- **Emmet in Vue, Svelte and Astro templates**: these use Muster's custom Monarch grammars; needs testing before enabling.

## Recommendation

Item 1 is done. Do 2 next: a real Format Document covers most of the day-to-day gap with VS Code. Then 4 for efront theme work.
