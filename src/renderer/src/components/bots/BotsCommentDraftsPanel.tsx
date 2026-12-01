// The drafts column beside the Bots webview: comment drafts, task drafts, or a switch between them. Collapses to a rail with the waiting count;
// on narrow pages the open panel overlays the webview instead of taking a column.
import { MessageSquareText, PanelRightClose } from 'lucide-react'
import type React from 'react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { translate } from '@/i18n/i18n'
import type { TaskDraft } from '../../../../shared/task-draft-types'
import { CommentDraftsBrowser } from '../comment-drafts/CommentDraftsBrowser'
import type { DraftsBrowserFeed } from '../comment-drafts/DraftsBrowser'
import { TaskDraftsBrowser } from '../task-drafts/TaskDraftsBrowser'
import { BotsDraftsKindSwitch, useBotsDraftKind } from './BotsDraftsKindSwitch'
import { BotsDraftsPanelAside } from './BotsDraftsPanelAside'
import type { BotsCommentDraftsState } from './use-bots-comment-drafts'

const NO_TASK_DRAFTS: DraftsBrowserFeed<TaskDraft> = {
  drafts: [],
  scoped: [],
  hasScope: false,
  error: null,
  loaded: true
}

export function BotsCommentDraftsPanel({
  state,
  taskFeed = NO_TASK_DRAFTS,
  open,
  overlay,
  onOpenChange
}: {
  state: Pick<BotsCommentDraftsState, 'drafts' | 'tasks' | 'error' | 'loaded'>
  taskFeed?: DraftsBrowserFeed<TaskDraft>
  open: boolean
  overlay: boolean
  onOpenChange: (open: boolean) => void
}): React.JSX.Element | null {
  const kinds = useBotsDraftKind({ comment: state.drafts.length, task: taskFeed.drafts.length })
  const count = state.drafts.length + taskFeed.drafts.length
  // Once open with drafts, the panel outlives the last one (an empty state) until it is collapsed.
  const [kept, setKept] = useState(false)
  if (open && count > 0 && !kept) {
    setKept(true)
  } else if (!open && kept) {
    setKept(false)
  }
  if (count === 0 && !(open && kept)) {
    return null
  }
  const hasTasks = taskFeed.drafts.length > 0
  const countLabel = hasTasks
    ? translate('auto.components.bots.drafts.count', '{{value0}} drafts waiting', {
        value0: String(count)
      })
    : translate('auto.components.bots.commentDrafts.count', '{{value0}} comment drafts waiting', {
        value0: String(count)
      })

  const rail = (
    <div className="flex w-11 shrink-0 flex-col items-center border-l border-chat-line-2 bg-background pt-3">
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={countLabel}
            aria-expanded={open}
            onClick={() => onOpenChange(!open)}
            className="relative"
          >
            <MessageSquareText className="size-4" />
            {count > 0 ? (
              <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-foreground px-1 text-2xs font-medium text-background tabular-nums">
                {count}
              </span>
            ) : null}
          </Button>
        </TooltipTrigger>
        <TooltipContent side="left">{countLabel}</TooltipContent>
      </Tooltip>
    </div>
  )

  if (!open) {
    return rail
  }

  const collapse = (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          className="text-chat-ink-tertiary hover:text-foreground"
          aria-label={translate('auto.components.bots.commentDrafts.collapse', 'Collapse')}
          onClick={() => onOpenChange(false)}
        >
          <PanelRightClose className="size-3.5" />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="left">
        {translate('auto.components.bots.commentDrafts.collapse', 'Collapse')}
      </TooltipContent>
    </Tooltip>
  )

  return (
    <>
      {overlay ? rail : null}
      <BotsDraftsPanelAside
        label={
          hasTasks
            ? translate('auto.components.bots.drafts.panelLabel', 'Drafts')
            : translate('auto.components.bots.commentDrafts.panelLabel', 'Comment drafts')
        }
        overlay={overlay}
        onEscape={() => onOpenChange(false)}
      >
        {/* Its own row: the header has no room beside the browser's icons. */}
        {kinds.both ? (
          <div className="shrink-0 px-3 pt-2">
            <BotsDraftsKindSwitch state={kinds} />
          </div>
        ) : null}
        <div className="flex min-h-0 flex-1 flex-col">
          {kinds.kind === 'task' ? (
            <TaskDraftsBrowser feed={taskFeed} headerEnd={collapse} />
          ) : (
            <CommentDraftsBrowser
              feed={{ ...state, scoped: state.drafts, hasScope: false }}
              headerEnd={collapse}
            />
          )}
        </div>
      </BotsDraftsPanelAside>
    </>
  )
}
