import { describe, expect, it } from 'vitest'
import { resolveLocalWorktreePath } from './runtime-git-client'

const worktreeId = 'repo-1::/sites/hub/app/public'

describe('resolveLocalWorktreePath', () => {
  it('keeps a nested repo path inside the worktree', () => {
    expect(
      resolveLocalWorktreePath({
        settings: null,
        worktreeId,
        worktreePath: '/sites/hub/app/public/wp-content/themes/efront'
      })
    ).toBe('/sites/hub/app/public/wp-content/themes/efront')
  })

  it('falls back to the worktree root for anything outside it', () => {
    for (const worktreePath of [
      '/sites/other',
      '/sites/hub/app/public-old',
      '/sites/hub/app/public/../secret',
      '/sites/hub/app/public'
    ]) {
      expect(resolveLocalWorktreePath({ settings: null, worktreeId, worktreePath })).toBe(
        '/sites/hub/app/public'
      )
    }
  })

  it('handles Windows paths', () => {
    expect(
      resolveLocalWorktreePath({
        settings: null,
        worktreeId: 'repo-1::C:\\sites\\hub',
        worktreePath: 'C:\\sites\\hub\\theme'
      })
    ).toBe('C:\\sites\\hub\\theme')
  })
})
