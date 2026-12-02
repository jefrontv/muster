import { describe, expect, it } from 'vitest'

import { textMateMonacoTheme, textMateThemeRules } from './textmate-monaco-theme'

describe('textMateThemeRules', () => {
  it('adds a rule and 15 font-style variants per colour', () => {
    const rules = textMateThemeRules([undefined, '#C5C8C6', '#9872A2'])

    expect(rules).toHaveLength(32)
    expect(rules[0]).toEqual({ token: 'tm1', foreground: 'C5C8C6' })
    expect(rules).toContainEqual({ token: 'tm2.f1', foreground: '9872A2', fontStyle: 'italic' })
    expect(rules).toContainEqual({
      token: 'tm2.f15',
      foreground: '9872A2',
      fontStyle: 'italic bold underline strikethrough'
    })
  })

  it('expands short hex and drops alpha', () => {
    const rules = textMateThemeRules([undefined, '#abc', '#11223344'])

    expect(rules).toContainEqual({ token: 'tm1', foreground: 'aabbcc' })
    expect(rules).toContainEqual({ token: 'tm2', foreground: '112233' })
  })
})

describe('textMateMonacoTheme', () => {
  it('keeps the base rules and colours', () => {
    const theme = textMateMonacoTheme(
      {
        base: 'vs-dark',
        inherit: true,
        rules: [{ token: 'comment', foreground: '777777' }],
        colors: { 'editor.background': '#101010' }
      },
      [undefined, '#ffffff']
    )

    expect(theme.base).toBe('vs-dark')
    expect(theme.colors).toEqual({ 'editor.background': '#101010' })
    expect(theme.rules[0]).toEqual({ token: 'comment', foreground: '777777' })
    expect(theme.rules[1]).toEqual({ token: 'tm1', foreground: 'ffffff' })
  })
})
