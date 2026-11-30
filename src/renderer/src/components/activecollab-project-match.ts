// Reading ActiveCollab project names: the job-number prefix ("30462 - Ownworld 2026") and which
// projects a repo folder name most likely belongs to.
import type { ActiveCollabProject } from '../../../shared/activecollab-types'

export function splitProjectName(name: string): { number: string | null; title: string } {
  const match = /^(\d{3,6})\s*[-–—:]\s*(.+)$/.exec(name.trim())
  return match ? { number: match[1], title: match[2] } : { number: null, title: name }
}

// Folder words that say nothing about which client it is.
const NOISE = new Set([
  'app',
  'public',
  'site',
  'sites',
  'www',
  'com',
  'net',
  'org',
  'au',
  'wp',
  'theme',
  'web',
  'website'
])

function words(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length >= 3 && !NOISE.has(word))
}

/** Up to three open projects sharing the most words with the repo name, best first. */
export function suggestProjects(
  projects: readonly ActiveCollabProject[],
  repoName: string | null | undefined
): ActiveCollabProject[] {
  const wanted = repoName ? words(repoName) : []
  if (wanted.length === 0) {
    return []
  }
  return projects
    .map((project) => {
      const have = new Set(words(splitProjectName(project.name).title))
      return { project, score: wanted.filter((word) => have.has(word)).length }
    })
    .filter((entry) => entry.score > 0)
    .toSorted(
      (a, b) => b.score - a.score || (b.project.openTaskCount ?? 0) - (a.project.openTaskCount ?? 0)
    )
    .slice(0, 3)
    .map((entry) => entry.project)
}
