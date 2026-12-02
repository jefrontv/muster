import { describe, expect, it } from 'vitest'

import {
  compileFileExplorerNameFilterRegex,
  createFileExplorerNameFilterMatcher,
  getFileExplorerNameFilterIgnoredQueryRelativePaths
} from './file-explorer-name-filter-projection'

const PATHS = ['src/app.scss', 'src/theme.sass', 'src/app.ts', 'template/login.php', 'README.md']

function filter(query: string, useRegex: boolean): string[] {
  const matches = createFileExplorerNameFilterMatcher(query, useRegex)
  return matches ? PATHS.filter(matches) : PATHS
}

describe('createFileExplorerNameFilterMatcher', () => {
  it('matches every plain word as a substring', () => {
    expect(filter('src scss', false)).toEqual(['src/app.scss'])
  })

  it('matches a regex against the relative path, ignoring case', () => {
    expect(filter('\\.(scss|sass)$', true)).toEqual(['src/app.scss', 'src/theme.sass'])
    expect(filter('^TEMPLATE/', true)).toEqual(['template/login.php'])
  })

  it('treats regex syntax literally when the toggle is off', () => {
    expect(filter('\\.(scss|sass)$', false)).toEqual([])
  })

  it('matches nothing for an invalid regex and filters nothing when empty', () => {
    expect(filter('(scss', true)).toEqual([])
    expect(createFileExplorerNameFilterMatcher('  ', true)).toBeNull()
  })
})

describe('compileFileExplorerNameFilterRegex', () => {
  it('tells empty, invalid and valid patterns apart', () => {
    expect(compileFileExplorerNameFilterRegex('')).toBeUndefined()
    expect(compileFileExplorerNameFilterRegex('[')).toBeNull()
    expect(compileFileExplorerNameFilterRegex('\\.php$')?.test('a.PHP')).toBe(true)
  })
})

describe('getFileExplorerNameFilterIgnoredQueryRelativePaths', () => {
  it('uses the regex when the toggle is on', () => {
    expect(
      getFileExplorerNameFilterIgnoredQueryRelativePaths(
        { query: '\\.md$', useRegex: true, relativePaths: PATHS },
        true
      )
    ).toEqual(['README.md'])
  })
})
