import { describe, expect, it } from 'vitest'
import { resolveStackIndex, stackKeyStep, stepStackIndex } from './comment-drafts-stack'

const key = (k: string, extra: Partial<{ metaKey: boolean; target: unknown }> = {}) =>
  ({
    key: k,
    metaKey: false,
    ctrlKey: false,
    altKey: false,
    target: null,
    ...extra
  }) as Parameters<typeof stackKeyStep>[0]

describe('comment drafts stack', () => {
  it('follows the shown draft by id and lands on the next one when it is posted', () => {
    expect(resolveStackIndex(['a', 'b', 'c'], 'b', 0)).toBe(1)
    expect(resolveStackIndex(['a', 'c'], 'b', 1)).toBe(1)
    expect(resolveStackIndex(['a'], 'c', 2)).toBe(0)
    expect(resolveStackIndex([], 'a', 3)).toBe(0)
  })

  it('wraps at both ends', () => {
    expect(stepStackIndex(2, 1, 3)).toBe(0)
    expect(stepStackIndex(0, -1, 3)).toBe(2)
  })

  it('pages on arrows and J/K, not with modifiers or while typing', () => {
    expect(stackKeyStep(key('ArrowRight'))).toBe(1)
    expect(stackKeyStep(key('k'))).toBe(-1)
    expect(stackKeyStep(key('ArrowRight', { metaKey: true }))).toBe(0)
    const typing = { closest: () => ({}) }
    expect(stackKeyStep(key('j', { target: typing }))).toBe(0)
    expect(stackKeyStep(key('x'))).toBe(0)
  })
})
