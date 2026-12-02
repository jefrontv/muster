import type { LanguageRegistration } from 'shiki/core'

// Shiki's `php` grammar is source.php, which reads a whole file as PHP code. VS Code opens .php
// files with this wrapper instead (vscode extensions/php html.tmLanguage.json, MIT): HTML first,
// PHP only between <?php and ?>, including inside tags and inline script and style blocks.
const PHP_IN_HTML_INJECTION = [
  'L:text.html.php - (meta.embedded | meta.tag)',
  'L:((text.html.php meta.tag) - (meta.embedded.block.php | meta.embedded.line.php))',
  'L:(source.js - (meta.embedded.block.php | meta.embedded.line.php))',
  'L:(source.css - (meta.embedded.block.php | meta.embedded.line.php))'
].join(', ')

function phpTag(name: string, begin: string) {
  return {
    begin,
    beginCaptures: { 0: { name: 'punctuation.section.embedded.begin.php' } },
    end: '(\\?)>',
    endCaptures: {
      0: { name: 'punctuation.section.embedded.end.php' },
      1: { name: 'source.php' }
    },
    contentName: 'source.php',
    name,
    patterns: [{ include: 'source.php' }]
  }
}

export const PHP_HTML_GRAMMAR = {
  name: 'php-html',
  scopeName: 'text.html.php',
  embeddedLangs: ['html-derivative', 'php'],
  injections: {
    [PHP_IN_HTML_INJECTION]: { patterns: [{ include: '#php-tag' }] }
  },
  patterns: [{ include: 'text.html.derivative' }],
  repository: {
    'php-tag': {
      patterns: [
        // A tag that does not close on the same line is a block; one that does is a line.
        phpTag('meta.embedded.block.php', '<\\?(?i:php|=)?(?![^?]*\\?>)'),
        phpTag('meta.embedded.line.php', '<\\?(?i:php|=)?')
      ]
    }
  }
} as unknown as LanguageRegistration

export async function loadPhpHtmlGrammar(): Promise<{ default: LanguageRegistration[] }> {
  const [php, htmlDerivative] = await Promise.all([
    import('shiki/dist/langs/php.mjs'),
    import('shiki/dist/langs/html-derivative.mjs')
  ])
  return { default: [...htmlDerivative.default, ...php.default, PHP_HTML_GRAMMAR] }
}
