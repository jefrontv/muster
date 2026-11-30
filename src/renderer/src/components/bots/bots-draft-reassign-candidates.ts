// Who "Post & reassign" offers: people on this task (mentioned in the draft, delegator, creator,
// subscribers), with the last pick in this project first only when it is one of them. Never you.
import type { BotsHandBackPerson } from '../../../../shared/bots-comment-draft-types'
import type { HandBackTo } from './bots-comment-draft-post-action'

const STORAGE_PREFIX = 'muster.bots.reassign.'

export function draftMentionedPeople(bodyHtml: string): HandBackTo[] {
  const doc = new DOMParser().parseFromString(bodyHtml, 'text/html')
  const people: HandBackTo[] = []
  for (const node of doc.querySelectorAll<HTMLElement>('[data-user-id]')) {
    const userId = Number(node.dataset.userId)
    const name = node.textContent?.replace(/^@/, '').trim()
    if (Number.isInteger(userId) && userId > 0 && name) {
      people.push({ userId, name })
    }
  }
  return people
}

export function reassignCandidates(args: {
  remembered: HandBackTo | null
  bodyHtml: string
  handBackPeople: readonly BotsHandBackPerson[]
  /** Loaded when the menu opens; empty until then. */
  subscribers?: readonly HandBackTo[]
  selfId: number | null
}): HandBackTo[] {
  const onTask = [
    ...draftMentionedPeople(args.bodyHtml),
    ...args.handBackPeople.map(({ userId, name }) => ({ userId, name })),
    ...(args.subscribers ?? [])
  ]
  const remembered = args.remembered
  // A pick from another task in this project may not be on this one, or may not see a hidden task.
  const rememberedOnTask =
    remembered && onTask.some((person) => person.userId === remembered.userId) ? [remembered] : []
  const ordered = [...rememberedOnTask, ...onTask]
  const seen = new Set<number>()
  return ordered.filter((person) => {
    if (person.userId === args.selfId || seen.has(person.userId)) {
      return false
    }
    seen.add(person.userId)
    return true
  })
}

export function rememberedReassign(projectId: number): HandBackTo | null {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${projectId}`)
    const parsed = raw ? (JSON.parse(raw) as Partial<HandBackTo>) : null
    return typeof parsed?.userId === 'number' && typeof parsed.name === 'string'
      ? { userId: parsed.userId, name: parsed.name }
      : null
  } catch {
    return null
  }
}

export function rememberReassign(projectId: number, person: HandBackTo): void {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${projectId}`, JSON.stringify(person))
  } catch {
    // Remembering is a convenience; posting already succeeded or failed on its own.
  }
}
