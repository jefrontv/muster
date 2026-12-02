import type * as Monaco from 'monaco-editor'

import { ruleColor } from '../../../../shared/vscode-theme-to-monaco'

// TextMate FontStyle bits.
const FONT_STYLE_BITS: readonly [number, string][] = [
  [1, 'italic'],
  [2, 'bold'],
  [4, 'underline'],
  [8, 'strikethrough']
]

function fontStyleName(bits: number): string {
  return FONT_STYLE_BITS.filter(([bit]) => bits & bit)
    .map(([, name]) => name)
    .join(' ')
}

/** `#abc` and `#abcd` expanded, since Monaco rules only take six digits. */
function colorMapRuleColor(color: string | undefined): string | undefined {
  const short = color?.match(/^#?([0-9a-f]{3,4})$/i)
  if (short) {
    return Array.from(short[1].slice(0, 3), (digit) => digit + digit).join('')
  }
  return ruleColor(color)
}

/**
 * One Monaco rule per colour-map entry, plus a variant for each font-style combination, matching
 * the token names from `textMateTokenName`.
 */
export function textMateThemeRules(
  colorMap: readonly (string | undefined)[]
): Monaco.editor.ITokenThemeRule[] {
  const rules: Monaco.editor.ITokenThemeRule[] = []
  colorMap.forEach((color, index) => {
    const foreground = colorMapRuleColor(color)
    if (foreground === undefined) {
      return
    }
    rules.push({ token: `tm${index}`, foreground })
    for (let bits = 1; bits <= 15; bits += 1) {
      rules.push({ token: `tm${index}.f${bits}`, foreground, fontStyle: fontStyleName(bits) })
    }
  })
  return rules
}

/** The Monaco theme for TextMate tokens: the base definition keeps chrome and Monarch rules. */
export function textMateMonacoTheme(
  base: Monaco.editor.IStandaloneThemeData,
  colorMap: readonly (string | undefined)[]
): Monaco.editor.IStandaloneThemeData {
  return { ...base, rules: [...base.rules, ...textMateThemeRules(colorMap)] }
}
