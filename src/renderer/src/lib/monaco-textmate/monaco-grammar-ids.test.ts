import { describe, expect, it } from 'vitest'

import { TEXTMATE_GRAMMARS } from './monaco-grammar-ids'

describe('TEXTMATE_GRAMMARS', () => {
  it('uses the JSX grammars for the shared ts/tsx and js/jsx ids', () => {
    expect(TEXTMATE_GRAMMARS.typescript.name).toBe('tsx')
    expect(TEXTMATE_GRAMMARS.javascript.name).toBe('jsx')
  })

  it('loads a grammar registered under each mapped name', async () => {
    for (const [languageId, grammar] of Object.entries(TEXTMATE_GRAMMARS)) {
      const { default: registrations } = await grammar.load()
      expect(
        registrations.map((registration) => registration.name),
        languageId
      ).toContain(grammar.name)
    }
  })
})
