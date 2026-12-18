import { describe, expect, it } from 'vitest'
import {
  getActiveGitSubpath,
  getSourceControlPathPrefix,
  getSourceControlRoot,
  hasSourceControl,
  normalizeGitSubpath
} from './source-control-root'

const folder = (gitSubpath?: string) => ({ kind: 'folder' as const, gitSubpath })

describe('normalizeGitSubpath', () => {
  it('keeps a relative path in forward slashes', () => {
    expect(normalizeGitSubpath('app/public/wp-content/themes/efront/')).toBe(
      'app/public/wp-content/themes/efront'
    )
    expect(normalizeGitSubpath('app\\public\\theme')).toBe('app/public/theme')
    expect(normalizeGitSubpath('./theme')).toBe('theme')
  })

  it('keeps an empty string as "no repo"', () => {
    expect(normalizeGitSubpath('')).toBe('')
  })

  it('rejects paths that leave the project', () => {
    expect(normalizeGitSubpath('/etc')).toBeNull()
    expect(normalizeGitSubpath('C:\\Windows')).toBeNull()
    expect(normalizeGitSubpath('theme/../../secret')).toBeNull()
    expect(normalizeGitSubpath(42)).toBeNull()
  })
})

describe('getSourceControlRoot', () => {
  it('joins the subpath onto a posix workspace path', () => {
    expect(getSourceControlRoot(folder('wp-content/themes/efront'), '/sites/hub/app/public/')).toBe(
      '/sites/hub/app/public/wp-content/themes/efront'
    )
  })

  it('uses backslashes for a Windows workspace path', () => {
    expect(getSourceControlRoot(folder('themes/efront'), 'C:\\sites\\hub')).toBe(
      'C:\\sites\\hub\\themes\\efront'
    )
  })

  it('leaves the path alone without a subpath, or when the project has its own git root', () => {
    expect(getSourceControlRoot(folder(), '/sites/hub')).toBe('/sites/hub')
    expect(getSourceControlRoot(folder(''), '/sites/hub')).toBe('/sites/hub')
    expect(getSourceControlRoot({ kind: 'git', gitSubpath: 'theme' }, '/repo')).toBe('/repo')
    expect(
      getSourceControlRoot({ kind: 'folder', gitBacked: true, gitSubpath: 'theme' }, '/repo')
    ).toBe('/repo')
  })
})

describe('source control availability', () => {
  it('turns on for a folder project with a subpath only', () => {
    expect(hasSourceControl(folder('theme'))).toBe(true)
    expect(hasSourceControl(folder(''))).toBe(false)
    expect(hasSourceControl(folder())).toBe(false)
    expect(getActiveGitSubpath(folder(''))).toBeNull()
  })

  it('prefixes status paths with the subpath', () => {
    expect(getSourceControlPathPrefix(folder('wp-content/themes/efront'))).toBe(
      'wp-content/themes/efront/'
    )
    expect(getSourceControlPathPrefix(folder())).toBe('')
  })
})
