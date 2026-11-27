import { describe, expect, it, vi } from 'vitest'

vi.mock('../telemetry/client', () => ({ track: vi.fn() }))

import { cloneProviderOf } from './site-setup-telemetry'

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
