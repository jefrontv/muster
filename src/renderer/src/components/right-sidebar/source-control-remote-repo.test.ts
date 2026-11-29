import { describe, expect, it } from 'vitest'
import { parseRemoteRepo } from './source-control-remote-repo'

describe('parseRemoteRepo', () => {
  it('links ssh.bitbucket.org remotes to bitbucket.org', () => {
    const expected = {
      provider: 'bitbucket',
      path: 'team/repo',
      webBaseUrl: 'https://bitbucket.org/team/repo'
    }
    expect(parseRemoteRepo('git@ssh.bitbucket.org:team/repo.git')).toEqual(expected)
    expect(parseRemoteRepo('ssh://git@ssh.bitbucket.org/team/repo.git')).toEqual(expected)
  })

  it('links ssh.github.com remotes to github.com', () => {
    expect(parseRemoteRepo('git@ssh.github.com:Org/Repo.git')).toEqual({
      provider: 'github',
      path: 'Org/Repo',
      webBaseUrl: 'https://github.com/Org/Repo'
    })
  })

  it('keeps bitbucket.org https remotes on their own origin', () => {
    expect(parseRemoteRepo('https://bitbucket.org/team/repo.git')?.webBaseUrl).toBe(
      'https://bitbucket.org/team/repo'
    )
  })
})
