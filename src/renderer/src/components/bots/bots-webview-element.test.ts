import { describe, expect, it } from 'vitest'
import { createBotsWebview } from './bots-webview-element'

function fakeDocument() {
  const calls: [string, string][] = []
  const element = {
    className: '',
    setAttribute: (name: string, value: string) => calls.push([name, value])
  }
  return { calls, doc: { createElement: () => element } as unknown as Document }
}

describe('createBotsWebview', () => {
  it('allows popups and sets the partition before src', () => {
    const { calls, doc } = fakeDocument()
    createBotsWebview(doc, 'persist:bots', 'http://127.0.0.1:4100/')
    expect(calls).toEqual([
      ['partition', 'persist:bots'],
      ['allowpopups', ''],
      ['src', 'http://127.0.0.1:4100/']
    ])
  })
})
