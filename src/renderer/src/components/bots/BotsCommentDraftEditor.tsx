// The draft's Comment view inside BotsDraftDialog, with the ActiveCollab rich editor. A bot amend
// while editing never replaces the person's text: it raises a banner offering the bot's version.
import { LoaderCircle, Paperclip } from 'lucide-react'
import type React from 'react'
import { useEffect, useRef, useState } from 'react'
import { useEditorState } from '@tiptap/react'
import { Button } from '@/components/ui/button'
import { DialogFooter } from '@/components/ui/dialog'
import { translate } from '@/i18n/i18n'
import { hasBoundedCommentBodyText } from '@/lib/comment-body-submit-state'
import type {
  BotsCommentDraft,
  BotsCommentDraftFailure,
  BotsCommentDraftTask
} from '../../../../shared/bots-comment-draft-types'
import { activeCollabCommentBodyHtml } from '../activecollab-comment-body-html'
import { activeCollabCommentHtmlForEditor } from '../activecollab-comment-mention-document'
import {
  ActiveCollabRichBodyFrame,
  useActiveCollabRichBody
} from '../activecollab-rich-body-editor'
import { describeBotsCommentDraftFailure } from './bots-comment-draft-failure-message'
import { BotsCommentDraftAttachments, postLabelWithFiles } from './BotsCommentDraftAttachments'
import { BotsCommentDraftPostButton } from './BotsCommentDraftPostButton'
import { commentDraftAuthorLabel } from '../comment-drafts/comment-draft-author'
import { useBotsDraftAttachmentAdding } from './use-bots-draft-attachment-adding'
import { postCommentDraft, type HandBackTo } from './bots-comment-draft-post-action'

type Busy = 'save' | 'post' | null

/** Read by the dialog: Escape must not close it over an open @mention menu or mid-request. */
export type BotsDraftEditorGuard = { menuOpen: boolean; busy: boolean }

export function BotsCommentDraftEditor({
  draft,
  task,
  guard,
  onClose
}: {
  /** The latest draft from the server; a newer version than the one being edited is a conflict. */
  draft: BotsCommentDraft
  task: BotsCommentDraftTask | undefined
  guard: React.RefObject<BotsDraftEditorGuard>
  onClose: () => void
}): React.JSX.Element {
  const [baseVersion, setBaseVersion] = useState(draft.version)
  const [conflict, setConflict] = useState<BotsCommentDraft | null>(null)
  const [busy, setBusy] = useState<Busy>(null)
  const [error, setError] = useState<string | null>(null)
  const body = useActiveCollabRichBody({
    projectId: draft.projectId,
    disabled: busy !== null,
    placeholder: translate(
      'auto.components.bots.commentDrafts.editorPlaceholder',
      'Write a comment'
    ),
    ariaLabel: translate('auto.components.bots.commentDrafts.editorLabel', 'Draft comment'),
    initialHtml: draft.bodyHtml,
    projectOnlyMentions: true
  })
  const { editor } = body
  useEffect(() => {
    guard.current = { menuOpen: body.menuOpen, busy: busy !== null }
  })
  const files = useBotsDraftAttachmentAdding(draft)
  // The serialised seed, so an untouched editor posts without writing a new version.
  const seededHtml = useRef<string | null>(null)
  useEffect(() => {
    if (editor && seededHtml.current === null) {
      seededHtml.current = activeCollabCommentBodyHtml(editor.state.doc)
      editor.commands.focus('end')
    }
  }, [editor])

  const hasText =
    useEditorState({
      editor,
      selector: ({ editor: current }) =>
        current === null ? false : hasBoundedCommentBodyText(current.getText())
    }) ?? false

  // Body of this editor's own write in flight; its version bump must not read as someone else's change.
  const ownWriteHtml = useRef<string | null>(null)
  const ownWrite =
    busy !== null || (draft.editedBy === 'user' && draft.bodyHtml === ownWriteHtml.current)
  const newer = conflict ?? (draft.version > baseVersion && !ownWrite ? draft : null)

  const currentEdit = (version: number) => {
    if (!editor) {
      return null
    }
    const bodyHtml = activeCollabCommentBodyHtml(editor.state.doc)
    return {
      bodyHtml,
      bodyText: editor.getText(),
      baseVersion: version,
      dirty: bodyHtml !== seededHtml.current
    }
  }

  const fail = (failure: BotsCommentDraftFailure): void => {
    if (failure.reason === 'conflict') {
      setConflict(failure.draft)
      return
    }
    setError(describeBotsCommentDraftFailure(failure, draft))
  }

  const save = async (version: number): Promise<void> => {
    const edit = currentEdit(version)
    if (!edit || !edit.bodyHtml) {
      return
    }
    if (!edit.dirty && version === baseVersion) {
      onClose()
      return
    }
    setBusy('save')
    setError(null)
    ownWriteHtml.current = edit.bodyHtml
    const result = await window.api.bots.updateCommentDraft({
      id: draft.id,
      bodyHtml: edit.bodyHtml,
      bodyText: edit.bodyText,
      baseVersion: edit.baseVersion
    })
    setBusy(null)
    if (result.ok) {
      onClose()
      return
    }
    fail(result)
  }

  const post = async (handBackTo?: HandBackTo): Promise<void> => {
    const edit = currentEdit(baseVersion)
    if (!edit || !edit.bodyHtml) {
      return
    }
    setBusy('post')
    setError(null)
    ownWriteHtml.current = edit.dirty ? edit.bodyHtml : null
    const result = await postCommentDraft(
      draft,
      {
        id: draft.id,
        edit: edit.dirty
          ? { bodyHtml: edit.bodyHtml, bodyText: edit.bodyText, baseVersion: edit.baseVersion }
          : undefined
      },
      handBackTo
    )
    setBusy(null)
    if (result.ok) {
      onClose()
      return
    }
    fail(result)
  }

  const useTheirs = (): void => {
    if (!editor || !newer) {
      return
    }
    editor.commands.setContent(activeCollabCommentHtmlForEditor(newer.bodyHtml), {
      contentType: 'html'
    })
    seededHtml.current = activeCollabCommentBodyHtml(editor.state.doc)
    setBaseVersion(newer.version)
    setConflict(null)
  }

  const keepMine = (): void => {
    if (!newer) {
      return
    }
    const version = newer.version
    setBaseVersion(version)
    setConflict(null)
    void save(version)
  }

  const close = (): void => {
    if (busy === null) {
      onClose()
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {newer ? (
        <div
          role="alert"
          className="flex flex-col gap-2 rounded-xl border border-chat-warn bg-chat-warn-tint px-3 py-2 text-xs text-chat-warn-ink"
        >
          <span>
            {newer.editedBy === 'user'
              ? translate(
                  'auto.components.bots.commentDrafts.changedElsewhere',
                  'This draft was changed in another window'
                )
              : translate(
                  'auto.components.bots.commentDrafts.botUpdated',
                  '{{value0}} updated this draft',
                  { value0: commentDraftAuthorLabel(newer) }
                )}
          </span>
          <div className="flex gap-2">
            <Button size="xs" variant="secondary" onClick={useTheirs}>
              {newer.editedBy === 'user'
                ? translate('auto.components.bots.commentDrafts.useNewer', 'Use that version')
                : translate('auto.components.bots.commentDrafts.useTheirs', "Use {{value0}}'s", {
                    value0: commentDraftAuthorLabel(newer)
                  })}
            </Button>
            <Button size="xs" variant="outline" onClick={keepMine}>
              {translate('auto.components.bots.commentDrafts.keepMine', 'Keep mine')}
            </Button>
          </div>
        </div>
      ) : null}
      <div
        data-slot="bots-draft-editor"
        // The editor takes the dialog's spare height; a long comment scrolls inside it.
        className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto scrollbar-sleek [&_.ProseMirror]:min-h-[140px]"
        onPaste={files.onPaste}
        {...files.dropTargetProps}
      >
        <ActiveCollabRichBodyFrame
          body={body}
          attachments={null}
          disabled={busy !== null}
          dragging={files.dragging}
          footer={null}
          // A ring here is clipped by the scroll area; a slightly lighter fill reads as focus instead.
          className="transition-colors focus-within:bg-foreground/[0.08] focus-within:ring-0"
        />
        <p className="text-2xs text-muted-foreground">
          {translate(
            'auto.components.bots.commentDrafts.mentionHint',
            'Type @ to mention someone on the project'
          )}
        </p>
      </div>
      {error || files.error ? (
        <p role="status" className="text-xs text-destructive">
          {error ?? files.error}
        </p>
      ) : null}
      <DialogFooter className="items-center gap-3 border-t border-border pt-3 sm:justify-between">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
          <Button
            type="button"
            variant="ghost"
            size="xs"
            disabled={busy !== null || files.busy}
            onClick={files.pick}
            className="text-chat-ink-secondary"
          >
            <Paperclip className="size-3.5" />
            {translate('auto.components.bots.commentDrafts.attachFiles', 'Attach files')}
          </Button>
          <BotsCommentDraftAttachments
            draft={draft}
            editable
            busy={files.busy}
            onRemove={files.remove}
          />
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={close}>
            {translate('auto.components.bots.commentDrafts.cancel', 'Cancel')}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={busy !== null || !hasText || newer !== null}
            onClick={() => void save(baseVersion)}
          >
            {busy === 'save' ? <LoaderCircle className="size-4 animate-spin" /> : null}
            {translate('auto.components.bots.commentDrafts.saveDraft', 'Save draft')}
          </Button>
          <BotsCommentDraftPostButton
            size="sm"
            label={postLabelWithFiles(
              translate('auto.components.bots.commentDrafts.postNow', 'Post to ActiveCollab'),
              draft
            )}
            busy={busy === 'post'}
            disabled={busy !== null || files.busy || !hasText || newer !== null}
            projectId={draft.projectId}
            taskId={draft.taskId}
            handBackPeople={task?.handBackPeople}
            getBodyHtml={() =>
              editor ? activeCollabCommentBodyHtml(editor.state.doc) : draft.bodyHtml
            }
            onPost={(handBackTo) => void post(handBackTo)}
          />
        </div>
      </DialogFooter>
    </div>
  )
}
