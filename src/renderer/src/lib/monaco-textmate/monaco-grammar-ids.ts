import type { LanguageRegistration } from 'shiki/core'

import { loadPhpHtmlGrammar } from './php-html-grammar'

export type TextMateGrammarSource = {
  /** The grammar's shiki name, which is also its name in the highlighter. */
  name: string
  /** One literal import per grammar so Vite gives each its own chunk. */
  load: () => Promise<{ default: LanguageRegistration[] }>
}

/**
 * Monaco language id to TextMate grammar. Monaco gives .ts/.tsx one id (and .js/.jsx another), so
 * those use the JSX grammars, which also cover plain files. json uses jsonc for tsconfig comments.
 */
export const TEXTMATE_GRAMMARS: Readonly<Record<string, TextMateGrammarSource>> = {
  astro: { name: 'astro', load: () => import('shiki/dist/langs/astro.mjs') },
  bat: { name: 'bat', load: () => import('shiki/dist/langs/bat.mjs') },
  c: { name: 'c', load: () => import('shiki/dist/langs/c.mjs') },
  clojure: { name: 'clojure', load: () => import('shiki/dist/langs/clojure.mjs') },
  cmake: { name: 'cmake', load: () => import('shiki/dist/langs/cmake.mjs') },
  cpp: { name: 'cpp', load: () => import('shiki/dist/langs/cpp.mjs') },
  csharp: { name: 'csharp', load: () => import('shiki/dist/langs/csharp.mjs') },
  css: { name: 'css', load: () => import('shiki/dist/langs/css.mjs') },
  csv: { name: 'csv', load: () => import('shiki/dist/langs/csv.mjs') },
  dart: { name: 'dart', load: () => import('shiki/dist/langs/dart.mjs') },
  dockerfile: { name: 'docker', load: () => import('shiki/dist/langs/docker.mjs') },
  elixir: { name: 'elixir', load: () => import('shiki/dist/langs/elixir.mjs') },
  erlang: { name: 'erlang', load: () => import('shiki/dist/langs/erlang.mjs') },
  go: { name: 'go', load: () => import('shiki/dist/langs/go.mjs') },
  graphql: { name: 'graphql', load: () => import('shiki/dist/langs/graphql.mjs') },
  haskell: { name: 'haskell', load: () => import('shiki/dist/langs/haskell.mjs') },
  hcl: { name: 'hcl', load: () => import('shiki/dist/langs/hcl.mjs') },
  html: { name: 'html', load: () => import('shiki/dist/langs/html.mjs') },
  ini: { name: 'ini', load: () => import('shiki/dist/langs/ini.mjs') },
  java: { name: 'java', load: () => import('shiki/dist/langs/java.mjs') },
  javascript: { name: 'jsx', load: () => import('shiki/dist/langs/jsx.mjs') },
  json: { name: 'jsonc', load: () => import('shiki/dist/langs/jsonc.mjs') },
  jsonl: { name: 'jsonl', load: () => import('shiki/dist/langs/jsonl.mjs') },
  kotlin: { name: 'kotlin', load: () => import('shiki/dist/langs/kotlin.mjs') },
  less: { name: 'less', load: () => import('shiki/dist/langs/less.mjs') },
  lua: { name: 'lua', load: () => import('shiki/dist/langs/lua.mjs') },
  makefile: { name: 'make', load: () => import('shiki/dist/langs/make.mjs') },
  markdown: { name: 'markdown', load: () => import('shiki/dist/langs/markdown.mjs') },
  mermaid: { name: 'mermaid', load: () => import('shiki/dist/langs/mermaid.mjs') },
  nim: { name: 'nim', load: () => import('shiki/dist/langs/nim.mjs') },
  // VS Code's HTML-first wrapper, so markup outside <?php ?> stays HTML.
  php: { name: 'php-html', load: loadPhpHtmlGrammar },
  powershell: { name: 'powershell', load: () => import('shiki/dist/langs/powershell.mjs') },
  proto: { name: 'proto', load: () => import('shiki/dist/langs/proto.mjs') },
  python: { name: 'python', load: () => import('shiki/dist/langs/python.mjs') },
  r: { name: 'r', load: () => import('shiki/dist/langs/r.mjs') },
  ruby: { name: 'ruby', load: () => import('shiki/dist/langs/ruby.mjs') },
  rust: { name: 'rust', load: () => import('shiki/dist/langs/rust.mjs') },
  scala: { name: 'scala', load: () => import('shiki/dist/langs/scala.mjs') },
  sass: { name: 'sass', load: () => import('shiki/dist/langs/sass.mjs') },
  scss: { name: 'scss', load: () => import('shiki/dist/langs/scss.mjs') },
  shell: { name: 'shellscript', load: () => import('shiki/dist/langs/shellscript.mjs') },
  sql: { name: 'sql', load: () => import('shiki/dist/langs/sql.mjs') },
  svelte: { name: 'svelte', load: () => import('shiki/dist/langs/svelte.mjs') },
  swift: { name: 'swift', load: () => import('shiki/dist/langs/swift.mjs') },
  systemverilog: {
    name: 'system-verilog',
    load: () => import('shiki/dist/langs/system-verilog.mjs')
  },
  tsv: { name: 'tsv', load: () => import('shiki/dist/langs/tsv.mjs') },
  typescript: { name: 'tsx', load: () => import('shiki/dist/langs/tsx.mjs') },
  verilog: { name: 'verilog', load: () => import('shiki/dist/langs/verilog.mjs') },
  vue: { name: 'vue', load: () => import('shiki/dist/langs/vue.mjs') },
  xml: { name: 'xml', load: () => import('shiki/dist/langs/xml.mjs') },
  yaml: { name: 'yaml', load: () => import('shiki/dist/langs/yaml.mjs') },
  handlebars: { name: 'handlebars', load: () => import('shiki/dist/langs/handlebars.mjs') },
  twig: { name: 'twig', load: () => import('shiki/dist/langs/twig.mjs') },
  liquid: { name: 'liquid', load: () => import('shiki/dist/langs/liquid.mjs') },
  razor: { name: 'razor', load: () => import('shiki/dist/langs/razor.mjs') }
}
