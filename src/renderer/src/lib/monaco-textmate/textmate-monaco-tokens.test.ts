import { describe, expect, it } from 'vitest'
import type * as Monaco from 'monaco-editor'
import { INITIAL } from 'shiki/textmate'
import type { IGrammar, StateStack } from 'shiki/textmate'

import { createTextMateTokensProvider, textMateTokenName } from './textmate-monaco-tokens'

// vscode-textmate metadata layout: token type at bit 8, font style at 11, foreground at 15.
function metadata(foreground: number, fontStyle = 0, tokenType = 0): number {
  return (foreground << 15) | (fontStyle << 11) | (tokenType << 8)
}

function fakeStack(id: string): StateStack {
  return {
    id,
    equals: (other: StateStack) => (other as unknown as { id: string }).id === id
  } as never
}

function fakeGrammar(result: { stoppedEarly?: boolean; endId?: string } = {}) {
  const calls: string[] = []
  const grammar = {
    tokenizeLine2(line: string) {
      calls.push(line)
      return {
        tokens: new Uint32Array([0, metadata(7), 3, metadata(4, 1, 1)]),
        ruleStack: fakeStack(result.endId ?? 'next'),
        stoppedEarly: result.stoppedEarly ?? false
      }
    }
  } as unknown as IGrammar
  return { grammar, calls }
}

describe('textMateTokenName', () => {
  it('names the colour index, font style and standard type', () => {
    expect(textMateTokenName(metadata(7))).toBe('tm7')
    expect(textMateTokenName(metadata(12, 1))).toBe('tm12.f1')
    expect(textMateTokenName(metadata(4, 3, 1))).toBe('tm4.f3.comment')
    expect(textMateTokenName(metadata(9, 0, 2))).toBe('tm9.string')
    expect(textMateTokenName(metadata(2, 0, 3))).toBe('tm2.regex')
  })
})

describe('createTextMateTokensProvider', () => {
  it('turns TextMate tokens into Monaco tokens', () => {
    const { grammar } = fakeGrammar()
    const provider = createTextMateTokensProvider(grammar)

    const result = provider.tokenize('let x', provider.getInitialState())

    expect(result.tokens).toEqual([
      { startIndex: 0, scopes: 'tm7' },
      { startIndex: 3, scopes: 'tm4.f1.comment' }
    ])
  })

  it('compares end states by rule stack so Monaco can stop re-tokenizing', () => {
    const { grammar } = fakeGrammar({ endId: 'same' })
    const provider = createTextMateTokensProvider(grammar)
    const start = provider.getInitialState()

    const first = provider.tokenize('a', start).endState
    const second = provider.tokenize('b', start).endState

    expect(first.equals(second)).toBe(true)
    expect(first.equals(start)).toBe(false)
    expect(first.clone()).toBe(first)
  })

  it('keeps the start state when a line runs out of time', () => {
    const { grammar } = fakeGrammar({ stoppedEarly: true })
    const provider = createTextMateTokensProvider(grammar)
    const start = provider.getInitialState()

    expect(provider.tokenize('slow', start).endState).toBe(start)
  })

  it('skips lines longer than Monaco tokenizes', () => {
    const { grammar, calls } = fakeGrammar()
    const provider = createTextMateTokensProvider(grammar)
    const start = provider.getInitialState()

    const result = provider.tokenize('x'.repeat(20_001), start)

    expect(calls).toEqual([])
    expect(result).toEqual({ tokens: [{ startIndex: 0, scopes: '' }], endState: start })
  })

  it('starts from the initial rule stack', () => {
    const { grammar } = fakeGrammar()
    const state = createTextMateTokensProvider(
      grammar
    ).getInitialState() as Monaco.languages.IState & {
      ruleStack: StateStack
    }

    expect(state.ruleStack).toBe(INITIAL)
  })
})
