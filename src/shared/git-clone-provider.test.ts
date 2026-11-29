import { describe, expect, it } from 'vitest'
import { cloneProviderOf } from './git-clone-provider'

describe('cloneProviderOf', () => {
  it.each([
    ['git@bitbucket.org:efront_au/site.git', 'bitbucket'],
    ['git@ssh.bitbucket.org:efront_au/site.git', 'bitbucket'],
    ['https://github.com/o/r.git', 'github'],
    ['git@gitlab.com:o/r.git', 'gitlab'],
    ['https://git.example.com/o/r.git', 'other'],
    ['https://notgithub.com/o/r.git', 'other'],
    ['', 'none'],
    [undefined, 'none']
  ])('%s is %s', (url, provider) => {
    expect(cloneProviderOf(url)).toBe(provider)
  })
})
