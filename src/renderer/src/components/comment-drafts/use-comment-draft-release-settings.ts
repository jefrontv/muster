// The timed release and confirm settings per draft kind, read and written through app settings.
import { useCallback } from 'react'
import { useAppStore } from '@/store'
import {
  readCommentDraftRelease,
  readTaskDraftRelease,
  type CommentDraftReleaseSettings,
  type DraftKind
} from '../../../../shared/comment-draft-release'
import type { GlobalSettings } from '../../../../shared/types'

export type CommentDraftReleasePrefs = {
  release: CommentDraftReleaseSettings
  confirm: boolean
  setRelease: (next: Partial<CommentDraftReleaseSettings>) => void
  setConfirm: (confirm: boolean) => void
}

// Comments and tasks keep separate timing and confirm switches.
const KEYS = {
  comment: { release: 'commentDraftRelease', confirm: 'confirmCommentDraftPosts' },
  task: { release: 'taskDraftRelease', confirm: 'confirmTaskDraftCreates' }
} as const

function readRelease(
  kind: DraftKind,
  stored: Partial<CommentDraftReleaseSettings> | undefined
): CommentDraftReleaseSettings {
  return kind === 'task'
    ? readTaskDraftRelease({ taskDraftRelease: stored })
    : readCommentDraftRelease({ commentDraftRelease: stored })
}

type ReleaseSettings = Pick<
  GlobalSettings,
  | 'commentDraftRelease'
  | 'taskDraftRelease'
  | 'confirmCommentDraftPosts'
  | 'confirmTaskDraftCreates'
>

export function currentCommentDraftRelease(
  kind: DraftKind = 'comment'
): CommentDraftReleaseSettings {
  const settings = useAppStore.getState().settings as ReleaseSettings | null
  return readRelease(kind, settings?.[KEYS[kind].release])
}

export function useCommentDraftReleasePrefs(kind: DraftKind = 'comment'): CommentDraftReleasePrefs {
  const keys = KEYS[kind]
  const stored = useAppStore((s) => (s.settings as ReleaseSettings | null)?.[keys.release])
  const confirm = useAppStore(
    (s) => (s.settings as ReleaseSettings | null)?.[keys.confirm] === true
  )
  const updateSettings = useAppStore((s) => s.updateSettings)
  const release = readRelease(kind, stored)
  const setRelease = useCallback(
    (next: Partial<CommentDraftReleaseSettings>) => {
      const merged = readRelease(kind, { ...readRelease(kind, stored), ...next })
      void updateSettings({ [keys.release]: merged })
    },
    [kind, keys, stored, updateSettings]
  )
  const setConfirm = useCallback(
    (value: boolean) => void updateSettings({ [keys.confirm]: value }),
    [keys, updateSettings]
  )
  return { release, confirm, setRelease, setConfirm }
}
