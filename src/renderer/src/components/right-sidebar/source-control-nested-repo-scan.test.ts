import { describe, expect, it } from 'vitest'
import type { NestedRepoScanResult } from '../../../../shared/types'
import { relativeNestedRepoCandidates } from './source-control-nested-repo-scan'

function scan(selectedPath: string, paths: string[]): NestedRepoScanResult {
  return {
    selectedPath,
    selectedPathKind: 'non_git_folder',
    repos: paths.map((path) => ({ path, displayName: path, depth: 1 })),
    truncated: false,
    timedOut: false,
    stopped: false,
    durationMs: 1,
    maxDepth: 6,
    maxRepos: 10,
    timeoutMs: 5000
  }
}

describe('relativeNestedRepoCandidates', () => {
  it('answers each repo relative to the project', () => {
    expect(
      relativeNestedRepoCandidates(
        scan('/Users/a/Local Sites/efront-hub/', [
          '/Users/a/Local Sites/efront-hub/app/public/wp-content/themes/efront'
        ])
      )
    ).toEqual(['app/public/wp-content/themes/efront'])
  })

  it('handles Windows paths and drops the root and anything outside it', () => {
    expect(
      relativeNestedRepoCandidates(
        scan('C:\\sites\\hub', [
          'C:\\sites\\hub',
          'C:\\sites\\hub\\theme',
          'D:\\other',
          'C:\\sites\\hub-old'
        ])
      )
    ).toEqual(['theme'])
  })
})
