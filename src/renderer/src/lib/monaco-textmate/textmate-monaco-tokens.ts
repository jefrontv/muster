import type * as Monaco from 'monaco-editor'
import { EncodedTokenMetadata, INITIAL } from 'shiki/textmate'
import type { IGrammar, StateStack } from 'shiki/textmate'

// Monaco's own defaults for maxTokenizationLineLength and the per-line tokenizer budget.
const MAX_LINE_LENGTH = 20_000
const LINE_TIME_LIMIT_MS = 500

// Indexed by StandardTokenType. Monaco derives a token's standard type (which brackets, Emmet and
// auto-closing read) from these words in its name.
const STANDARD_TYPE_SUFFIX = ['', '.comment', '.string', '.regex']

class TextMateTokenizerState implements Monaco.languages.IState {
  constructor(readonly ruleStack: StateStack) {}

  // StateStack is immutable, so a clone can share it.
  clone(): TextMateTokenizerState {
    return this
  }

  // Why: a real comparison lets Monaco stop re-tokenizing once a line ends in the same state as
  // before the edit, instead of running on to the end of the file.
  equals(other: Monaco.languages.IState): boolean {
    return (
      other === this ||
      (other instanceof TextMateTokenizerState && this.ruleStack.equals(other.ruleStack))
    )
  }
}

/**
 * Token name for one TextMate token: `tm<colour index>`, then `.f<font style bits>` when styled,
 * then the standard type. The colour index points into the active shiki theme's colour map, which
 * `textMateThemeRules` turns into Monaco rules.
 */
export function textMateTokenName(metadata: number): string {
  const foreground = EncodedTokenMetadata.getForeground(metadata)
  const fontStyle = EncodedTokenMetadata.getFontStyle(metadata)
  const standardType = STANDARD_TYPE_SUFFIX[EncodedTokenMetadata.getTokenType(metadata)] ?? ''
  return `tm${foreground}${fontStyle > 0 ? `.f${fontStyle}` : ''}${standardType}`
}

export function createTextMateTokensProvider(grammar: IGrammar): Monaco.languages.TokensProvider {
  const initial = new TextMateTokenizerState(INITIAL)
  return {
    getInitialState: () => initial,
    tokenize(line, state) {
      const previous = state instanceof TextMateTokenizerState ? state : initial
      if (line.length > MAX_LINE_LENGTH) {
        return { tokens: [{ startIndex: 0, scopes: '' }], endState: previous }
      }
      const result = grammar.tokenizeLine2(line, previous.ruleStack, LINE_TIME_LIMIT_MS)
      const tokens: Monaco.languages.IToken[] = []
      for (let index = 0; index < result.tokens.length; index += 2) {
        tokens.push({
          startIndex: result.tokens[index],
          scopes: textMateTokenName(result.tokens[index + 1])
        })
      }
      // A line cut short by the time limit hands on its start state so later lines still parse.
      return {
        tokens,
        endState: result.stoppedEarly ? previous : new TextMateTokenizerState(result.ruleStack)
      }
    }
  }
}
