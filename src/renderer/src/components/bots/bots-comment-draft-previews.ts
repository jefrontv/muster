import { useEffect, useState } from 'react'
import type { BotsCommentDraftAttachment } from '../../../../shared/bots-comment-draft-types'

const PREVIEWABLE = /^image\/(png|jpeg|gif|webp)$/
// Keyed by draft and file id; a draft's files never change in place, only come and go.
const previews = new Map<string, Promise<string | null>>()

export function isPreviewable(file: BotsCommentDraftAttachment): boolean {
  return PREVIEWABLE.test(file.mime)
}

function preview(draftId: string, file: BotsCommentDraftAttachment): Promise<string | null> {
  const key = `${draftId}:${file.id}`
  let pending = previews.get(key)
  if (!pending) {
    pending = window.api.bots
      .commentDraftAttachmentPreview({ id: draftId, attachmentId: file.id, mime: file.mime })
      .then((result) => (result.ok ? result.value : null))
      .catch(() => null)
    previews.set(key, pending)
  }
  return pending
}

export function usePreview(
  draftId: string,
  file: BotsCommentDraftAttachment | null
): string | null {
  const [loaded, setLoaded] = useState<{
    file: BotsCommentDraftAttachment
    url: string | null
  } | null>(null)
  useEffect(() => {
    if (!file || !isPreviewable(file)) {
      return
    }
    let live = true
    void preview(draftId, file).then((url) => live && setLoaded({ file, url }))
    return () => {
      live = false
    }
  }, [draftId, file])
  // Paging reuses one hook, so an answer for the previous file must not show under the next name.
  return loaded && file && loaded.file.id === file.id ? loaded.url : null
}
