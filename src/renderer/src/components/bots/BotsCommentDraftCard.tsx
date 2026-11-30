// One waiting draft: what it is for, who wrote it, a short preview, and the actions on it.
import {
  Ellipsis,
  ExternalLink,
  LoaderCircle,
  Paperclip,
  Trash2,
  Undo2,
  WandSparkles
} from 'lucide-react'
import type React from 'react'
import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { translate } from '@/i18n/i18n'
import { cn } from '@/lib/utils'
import type {
  BotsCommentDraft,
  BotsCommentDraftPostArgs,
  BotsCommentDraftResult,
  BotsCommentDraftTask
} from '../../../../shared/bots-comment-draft-types'
import { activeCollabStamp } from '../activecollab-task-timestamps'
import { BotsCommentDraftAttachments, postLabelWithFiles } from './BotsCommentDraftAttachments'
import { BotsCommentDraftBody } from './BotsCommentDraftBody'
import { BotsDraftDialog, type BotsDraftDialogView } from './BotsDraftDialog'
import { BotsCommentDraftPostButton } from './BotsCommentDraftPostButton'
import { draftPreviewHtml } from './bots-comment-draft-preview-html'
import { postCommentDraft } from './bots-comment-draft-post-action'
import { describeBotsCommentDraftFailure } from './bots-comment-draft-failure-message'
import { canonicalActiveCollabCommentHtml } from '../activecollab-comment-canonical-html'
import { commentDraftAuthorLabel } from '../comment-drafts/comment-draft-author'

type Action = 'post' | 'discard' | 'undo' | 'ask'

function IconAction({
  label,
  onClick,
  disabled,
  expanded,
  children
}: {
  label: string
  onClick: () => void
  disabled?: boolean
  expanded?: boolean
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={label}
          aria-expanded={expanded}
          disabled={disabled}
          onClick={onClick}
          className={cn(
            'text-chat-ink-tertiary hover:text-foreground',
            expanded && 'bg-foreground/[0.06] text-foreground'
          )}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

function editedLine(draft: BotsCommentDraft): string | null {
  if (draft.editedBy === 'user') {
    return translate('auto.components.bots.commentDrafts.editedByYou', 'Edited by you')
  }
  if (draft.version > 1) {
    return translate('auto.components.bots.commentDrafts.amendedBy', 'Amended by {{value0}}', {
      value0: commentDraftAuthorLabel(draft)
    })
  }
  return null
}

/** A bot's HTML goes out only as the editor would write it; a cleaned body is saved before posting. */
function postArgs(draft: BotsCommentDraft): BotsCommentDraftPostArgs {
  const bodyHtml = canonicalActiveCollabCommentHtml(draft.bodyHtml)
  return bodyHtml === draft.bodyHtml
    ? { id: draft.id }
    : { id: draft.id, edit: { bodyHtml, bodyText: draft.bodyText, baseVersion: draft.version } }
}

export function BotsCommentDraftCard({
  draft,
  task,
  bare = false,
  stickyActions = false,
  expanded = true,
  onExpand
}: {
  draft: BotsCommentDraft
  task: BotsCommentDraftTask | undefined
  /** Body and actions only, for a list row that already shows the header. */
  bare?: boolean
  /** Pins Post/Edit to the bottom of a scrolling container; the caller's surface must be bg-sidebar. */
  stickyActions?: boolean
  /** A collapsed list row shows a two-line preview and no files. */
  expanded?: boolean
  onExpand?: () => void
}): React.JSX.Element {
  const author = commentDraftAuthorLabel(draft)
  const [dialogView, setDialogView] = useState<BotsDraftDialogView | null>(null)
  const [asking, setAsking] = useState(false)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState<Action | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Tied to the version it was sent against, so it drops once the bot's amend arrives.
  const [notice, setNotice] = useState<{ text: string; version: number } | null>(null)

  const run = async <T,>(
    action: Action,
    call: () => Promise<BotsCommentDraftResult<T>>
  ): Promise<boolean> => {
    setBusy(action)
    setError(null)
    setNotice(null)
    const result = await call()
    setBusy(null)
    if (!result.ok) {
      setError(describeBotsCommentDraftFailure(result, draft))
    }
    return result.ok
  }

  const sendNote = async (): Promise<void> => {
    const trimmed = note.trim()
    if (!trimmed) {
      return
    }
    if (
      await run('ask', () => window.api.bots.commentDraftFeedback({ id: draft.id, note: trimmed }))
    ) {
      setNote('')
      setAsking(false)
      setNotice({
        text: translate('auto.components.bots.commentDrafts.askSent', 'Sent to {{value0}}', {
          value0: author
        }),
        version: draft.version
      })
    }
  }

  const title =
    task?.title ??
    translate('auto.components.bots.commentDrafts.taskFallback', 'Task #{{value0}}', {
      value0: String(draft.taskId)
    })
  const age = activeCollabStamp(draft.queuedAt, 'relative')
  const edited = editedLine(draft)
  const previewHtml = useMemo(() => draftPreviewHtml(draft.bodyHtml), [draft.bodyHtml])
  const locked = busy !== null

  return (
    <article
      aria-label={title}
      className={cn(
        'flex flex-col gap-2',
        !bare && 'rounded-lg border border-border bg-chat-raised p-3'
      )}
    >
      {bare ? null : (
        <header className="flex items-start gap-2.5">
          <span
            aria-hidden
            className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-foreground/[0.07] text-2xs font-medium text-chat-ink-secondary tabular-nums"
          >
            {draft.number ?? '–'}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-medium text-foreground" title={title}>
              {title}
            </p>
            <p className="truncate text-xs text-chat-ink-tertiary">
              {[task?.projectName, author].filter(Boolean).join(' · ')}
              {age ? (
                <>
                  {' · '}
                  <time dateTime={age.iso}>{age.label}</time>
                </>
              ) : null}
            </p>
          </div>
        </header>
      )}

      {edited ? (
        <p className="text-xs text-chat-ink-secondary">
          {edited}
          {draft.editedBy === 'bot' && draft.amendNote ? (
            <span className="text-chat-ink-tertiary">{` · ${draft.amendNote}`}</span>
          ) : null}
        </p>
      ) : null}

      {/* Expanded, rules set the comment apart from the details above and the actions below. */}
      <div
        className={cn(
          'flex flex-col gap-2',
          expanded &&
            (stickyActions
              ? 'mt-1.5 border-t border-foreground/10 pt-4 pb-1'
              : 'my-1.5 border-y border-foreground/10 py-4')
        )}
      >
        <BotsCommentDraftBody
          text={draft.bodyText}
          html={previewHtml}
          lines={!expanded ? 2 : bare ? null : 3}
          onExpand={expanded ? undefined : onExpand}
        />
        {expanded ? <BotsCommentDraftAttachments draft={draft} compact /> : null}
      </div>
      {dialogView ? (
        <BotsDraftDialog
          draft={draft}
          task={task}
          taskTitle={title}
          view={dialogView}
          onViewChange={setDialogView}
          onClose={() => setDialogView(null)}
        />
      ) : null}

      {/* In a fixed-height card the actions stay pinned under the scrolling comment. */}
      <div
        className={
          stickyActions
            ? 'sticky bottom-0 z-10 -mx-3 flex flex-col gap-2 border-t border-foreground/10 bg-sidebar px-3 pt-3'
            : 'contents'
        }
      >
        {asking ? (
          <form
            className="flex items-center gap-1.5"
            onSubmit={(event) => {
              event.preventDefault()
              void sendNote()
            }}
          >
            <Input
              autoFocus
              value={note}
              disabled={locked}
              onChange={(event) => setNote(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  event.stopPropagation()
                  setAsking(false)
                }
              }}
              aria-label={translate(
                'auto.components.bots.commentDrafts.askLabel',
                'What should {{value0}} change?',
                { value0: author }
              )}
              placeholder={translate(
                'auto.components.bots.commentDrafts.askPlaceholder',
                'Make it shorter…'
              )}
              className="h-7 text-xs md:text-xs"
            />
            <Button type="submit" size="xs" disabled={locked || !note.trim()}>
              {busy === 'ask' ? <LoaderCircle className="size-3.5 animate-spin" /> : null}
              {translate('auto.components.bots.commentDrafts.askSend', 'Send')}
            </Button>
          </form>
        ) : null}

        {/* Post and Edit lead; the rarer actions share one menu, with Discard last. */}
        <div className="flex items-center gap-1">
          <BotsCommentDraftPostButton
            size="xs"
            variant="secondary"
            label={translate('auto.components.bots.commentDrafts.post', 'Post')}
            ariaLabel={postLabelWithFiles(
              translate('auto.components.bots.commentDrafts.post', 'Post'),
              draft
            )}
            busy={busy === 'post'}
            disabled={locked}
            projectId={draft.projectId}
            taskId={draft.taskId}
            handBackPeople={task?.handBackPeople}
            getBodyHtml={() => draft.bodyHtml}
            onPost={(handBackTo) =>
              void run('post', () => postCommentDraft(draft, postArgs(draft), handBackTo))
            }
          />
          <Button
            type="button"
            size="xs"
            variant="ghost"
            disabled={locked}
            onClick={() => setDialogView('comment')}
            className="text-chat-ink-secondary hover:text-foreground"
          >
            {translate('auto.components.bots.commentDrafts.edit', 'Edit')}
          </Button>
          <div className="ml-auto flex shrink-0 items-center gap-0.5">
            {!expanded && draft.attachments.length > 0 ? (
              <span className="flex items-center gap-0.5 px-1 text-xs text-chat-ink-tertiary tabular-nums">
                <Paperclip aria-hidden className="size-3" />
                {draft.attachments.length}
              </span>
            ) : null}
            <IconAction
              label={translate(
                'auto.components.bots.commentDrafts.ask',
                'Ask {{value0}} to change…',
                {
                  value0: author
                }
              )}
              disabled={locked}
              expanded={asking}
              onClick={() => setAsking((open) => !open)}
            >
              <WandSparkles className="size-3.5" />
            </IconAction>
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label={translate(
                    'auto.components.bots.commentDrafts.moreActions',
                    'More actions'
                  )}
                  className="text-chat-ink-tertiary hover:text-foreground"
                >
                  <Ellipsis className="size-3.5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => setDialogView('task')}>
                  <ExternalLink className="size-3.5" />
                  {translate('auto.components.bots.commentDrafts.openTask', 'Open task')}
                </DropdownMenuItem>
                {draft.canUndo ? (
                  <DropdownMenuItem
                    disabled={locked}
                    onSelect={() =>
                      void run('undo', () => window.api.bots.undoCommentDraft(draft.id))
                    }
                  >
                    <Undo2 className="size-3.5" />
                    {translate('auto.components.bots.commentDrafts.undo', 'Undo last change')}
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  disabled={locked}
                  onSelect={() =>
                    void run('discard', () => window.api.bots.discardCommentDraft(draft.id))
                  }
                >
                  <Trash2 className="size-3.5" />
                  {translate('auto.components.bots.commentDrafts.discardDraft', 'Discard draft')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {error ? (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        ) : null}
        {notice?.version === draft.version ? (
          <p role="status" className="text-xs text-chat-ink-tertiary">
            {notice.text}
          </p>
        ) : null}
      </div>
    </article>
  )
}
