import { describe, expect, it } from 'vitest'
import { isBitbucketHostname, webHostForGitHost } from './git-host-aliases'

describe('git host aliases', () => {
  it('maps SSH aliases to the web host', () => {
    expect(webHostForGitHost('SSH.bitbucket.org')).toBe('bitbucket.org')
    expect(webHostForGitHost('ssh.github.com')).toBe('github.com')
    expect(webHostForGitHost('gitlab.com')).toBe('gitlab.com')
  })

  it('recognises every Bitbucket host', () => {
    for (const host of [
      'bitbucket.org',
      'www.bitbucket.org',
      'ssh.bitbucket.org',
      'altssh.bitbucket.org'
    ]) {
      expect(isBitbucketHostname(host)).toBe(true)
    }
    expect(isBitbucketHostname('bitbucket.example.com')).toBe(false)
  })
})
