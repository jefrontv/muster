import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  TAB_CREATE_MENU_QUERY_MAX_BYTES,
  buildTabCreateMenuOptions,
  findMatchingTabCreateMenuOptions,
  isTabCreateMenuQueryTooLarge,
  type TabCreateMenuOption
} from './tab-create-menu-options'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('tab create menu options', () => {
  const defaultOptions = buildTabCreateMenuOptions({
    terminalOnly: false,
    hasNewBrowser: true,
    hasNewMarkdown: true,
    hasOpenMarkdown: true
  })

  it('matches terminal and browser quick actions', () => {
    expect(
      findMatchingTabCreateMenuOptions('new terminal', defaultOptions).map((option) => option.kind)
    ).toEqual(['new-terminal'])
    expect(
      findMatchingTabCreateMenuOptions('browser', defaultOptions).map((option) => option.kind)
    ).toEqual(['new-browser'])
  })

  it('preserves default Windows shell order for tied terminal matches', () => {
    const options = buildTabCreateMenuOptions({
      terminalOnly: false,
      hasNewBrowser: false,
      hasNewMarkdown: false,
      hasOpenMarkdown: false,
      windowsShellEntries: [
        { label: 'PowerShell', shell: 'powershell.exe' },
        { label: 'CMD prompt', shell: 'cmd.exe' }
      ]
    })

    expect(
      findMatchingTabCreateMenuOptions('new terminal', options).map((option) => option.shell)
    ).toEqual(['powershell.exe', 'cmd.exe'])
  })

  it('offers Requests and Lighthouse tabs right after New Markdown when the workspace has a project', () => {
    const options = buildTabCreateMenuOptions({
      terminalOnly: false,
      hasNewBrowser: true,
      hasNewMarkdown: true,
      hasOpenMarkdown: true,
      hasProjectToolTabs: true
    })
    expect(options.map((option) => option.kind)).toEqual([
      'new-terminal',
      'new-browser',
      'new-markdown',
      'new-request',
      'new-lighthouse',
      'open-markdown'
    ])
    expect(
      findMatchingTabCreateMenuOptions('lighthouse', options).map((option) => option.kind)
    ).toEqual(['new-lighthouse'])
    expect(defaultOptions.some((option) => option.kind === 'new-request')).toBe(false)
  })

  it('returns no matches for an empty query', () => {
    expect(findMatchingTabCreateMenuOptions('', defaultOptions)).toEqual([])
    expect(findMatchingTabCreateMenuOptions('   ', defaultOptions)).toEqual([])
  })

  it('matches accepted pasted queries without whitespace regex replacement', () => {
    const replace = vi.spyOn(String.prototype, 'replace')
    const nonBreakingSpace = String.fromCharCode(160)
    const query = ['\tnew', nonBreakingSpace, '  terminal\n'].join('')

    expect(
      findMatchingTabCreateMenuOptions(query, defaultOptions).map((option) => option.kind)
    ).toEqual(['new-terminal'])
    expect(
      replace.mock.calls.filter(
        ([pattern]) => pattern instanceof RegExp && pattern.source === '\\s+'
      )
    ).toHaveLength(0)
  })

  it('rejects oversized pasted queries before scoring menu options', () => {
    const oversizedQuery = 'secret-tab-create-menu'.repeat(TAB_CREATE_MENU_QUERY_MAX_BYTES)
    const option = {
      id: 'new-terminal',
      kind: 'new-terminal',
      get label(): string {
        throw new Error('oversized tab-create menu queries must not scan labels')
      },
      get keywords(): readonly string[] {
        throw new Error('oversized tab-create menu queries must not scan keywords')
      }
    } as TabCreateMenuOption

    expect(isTabCreateMenuQueryTooLarge(oversizedQuery)).toBe(true)
    expect(findMatchingTabCreateMenuOptions(oversizedQuery, [option])).toEqual([])
  })
})
