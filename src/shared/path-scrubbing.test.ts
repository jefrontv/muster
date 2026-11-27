import { describe, expect, it } from 'vitest'
import { scrubPrivateText, scrubPrivateValue } from './path-scrubbing'

describe('scrubPrivateText', () => {
  it.each([
    ['cwd=/Users/jake/Sites/client-x/repo', 'cwd=[path]'],
    ['remote /home/ubuntu/www/site failed', 'remote [path] failed'],
    ['/Users/jake/Library/Application Support/Muster/logs/main.ndjson', '[path]'],
    ['~/Sites/client-x', '[path]'],
    ['C:\\Users\\Jake\\My Projects\\x\\notes.txt', '[path]'],
    ['\\\\server\\share\\folder\\file.txt', '[path]'],
    ['open file:///Users/jake/a/b.txt', 'open file://[path]'],
    ['mail jake@example.com', 'mail [email]']
  ])('scrubs %s', (input, expected) => {
    expect(scrubPrivateText(input)).toBe(expected)
  })

  it('keeps code file names and line numbers from stack frames', () => {
    expect(
      scrubPrivateText(
        'at fn (/Applications/Muster.app/Contents/Resources/app.asar/out/main/index.js:12:3)'
      )
    ).toBe('at fn ([path]/index.js:12:3)')
    expect(scrubPrivateText('C:\\Users\\Jake\\x\\y.ts:4')).toBe('[path]/y.ts:4')
  })

  it('leaves URLs, fractions and single-segment paths alone', () => {
    const text = 'see https://github.com/jefrontv/muster/issues/1 and 1/2 and/or /tmp'
    expect(scrubPrivateText(text)).toBe(text)
  })

  it('blanks identity literals as whole words only', () => {
    expect(
      scrubPrivateText('user jakev on Jakes-Mac.local; jakevx stays', {
        identityLiterals: ['jakev', 'Jakes-Mac.local', 'ab']
      })
    ).toBe('user [user] on [user]; jakevx stays')
  })
})

describe('scrubPrivateText performance', () => {
  it('stays linear on long unbroken text', () => {
    const started = Date.now()
    scrubPrivateText(`${'a'.repeat(1_000_000)} / ${'b c '.repeat(100_000)}`)
    expect(Date.now() - started).toBeLessThan(2_000)
  })
})

describe('scrubPrivateValue', () => {
  it('recurses through arrays and objects and keeps keys and non-strings', () => {
    expect(
      scrubPrivateValue({ cwd: '/home/u/p/q', n: 3, list: ['/Users/a/b'], nested: { ok: true } })
    ).toEqual({ cwd: '[path]', n: 3, list: ['[path]'], nested: { ok: true } })
  })
})
