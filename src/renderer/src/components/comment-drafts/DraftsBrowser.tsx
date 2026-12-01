// Drafts header, search, queue, list/stack views and project scope, for comment and task drafts alike.
import { Layers, List, Search, X, type LucideIcon } from 'lucide-react'
import type React from 'react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { translate } from '@/i18n/i18n'
import { cn } from '@/lib/utils'
import { CommentDraftReleaseMenu } from './CommentDraftReleaseMenu'
import { CommentDraftsQueuedList } from './CommentDraftsQueuedList'
import { useCommentDraftQueue } from './comment-draft-queue-feed'
import { useCommentDraftFocusRequest } from './comment-draft-focus-request'
import {
  readCommentDraftsView,
  writeCommentDraftsView,
  type CommentDraftsView
} from './comment-drafts-stack'
import { entryKind, type DraftKind } from '../../../../shared/comment-draft-release'

/** What differs between comment and task drafts; the browser handles everything else. */
export type DraftsBrowserKind<D extends { id: string }> = {
  kind: DraftKind
  title: string
  searchPlaceholder: string
  emptyBody: string
  EmptyIcon: LucideIcon
  filter: (drafts: readonly D[], query: string) => D[]
  renderList: (drafts: D[]) => React.ReactNode
  /** key resets the deck when the scope changes. */
  renderStack: (drafts: D[], key: string) => React.ReactNode
  /** Under the list or deck, given the drafts in view. */
  footer?: (drafts: D[]) => React.ReactNode
}

export type DraftsBrowserFeed<D> = {
  drafts: D[]
  scoped: D[]
  hasScope: boolean
  error: string | null
  loaded: boolean
}

export function DraftsBrowser<D extends { id: string }>({
  feed,
  kind: spec,
  title,
  headerEnd
}: {
  feed: DraftsBrowserFeed<D>
  kind: DraftsBrowserKind<D>
  /** Replaces the heading, e.g. the Bots panel's Comments / Tasks switch. */
  title?: React.ReactNode
  /** Trailing header controls, e.g. the Bots panel's collapse button. */
  headerEnd?: React.ReactNode
}): React.JSX.Element {
  const { drafts: allDrafts, scoped: allScoped, hasScope, error, loaded } = feed
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  // Hiding the search also clears it, so a forgotten filter never hides drafts.
  const toggleSearch = (): void => {
    setSearchOpen((open) => !open)
    setQuery('')
  }
  const drafts = spec.filter(allDrafts, query)
  const scoped = spec.filter(allScoped, query)
  const searching = query.trim() !== ''
  const [showAll, setShowAll] = useState(false)
  const fullQueue = useCommentDraftQueue()
  const queue = {
    ...fullQueue,
    entries: fullQueue.entries.filter((entry) => entryKind(entry) === spec.kind)
  }
  const [showQueued, setShowQueued] = useState(false)
  const focusRequest = useCommentDraftFocusRequest()
  const [seenFocus, setSeenFocus] = useState(0)
  // A Review request lands on the drafts view, unfiltered, in a scope that holds the draft.
  if (
    focusRequest &&
    focusRequest.seq !== seenFocus &&
    allDrafts.some((d) => d.id === focusRequest.id)
  ) {
    setSeenFocus(focusRequest.seq)
    setShowQueued(false)
    setQuery('')
    if (hasScope && !allScoped.some((d) => d.id === focusRequest.id)) {
      setShowAll(true)
    }
  }
  // The queued view closes itself once the last queued draft has gone.
  if (showQueued && queue.entries.length === 0) {
    setShowQueued(false)
  }
  const [view, setView] = useState<CommentDraftsView>(readCommentDraftsView)
  const pickView = (next: CommentDraftsView): void => {
    setView(next)
    writeCommentDraftsView(next)
  }
  const shown = showAll || !hasScope ? drafts : scoped
  const elsewhere = drafts.length - scoped.length

  const scopeButton = (all: boolean, label: string, count: number): React.JSX.Element => (
    <button
      type="button"
      aria-pressed={showAll === all}
      onClick={() => setShowAll(all)}
      className={cn(
        'rounded-full px-2 py-1 text-2xs font-medium transition-colors',
        showAll === all
          ? 'bg-foreground/[0.1] text-foreground'
          : 'text-chat-ink-tertiary hover:text-foreground'
      )}
    >
      {label} <span className="tabular-nums">{count}</span>
    </button>
  )

  const viewButton = (
    value: CommentDraftsView,
    label: string,
    Icon: typeof List
  ): React.JSX.Element => (
    <Button
      type="button"
      variant="ghost"
      size="icon-xs"
      aria-pressed={view === value}
      aria-label={label}
      title={label}
      onClick={() => pickView(value)}
      className={cn(
        view === value ? 'bg-foreground/[0.1] text-foreground' : 'text-chat-ink-tertiary'
      )}
    >
      <Icon />
    </Button>
  )

  return (
    <section aria-label={spec.title} className="flex h-full min-h-0 flex-col">
      <header className="flex h-10 shrink-0 items-center gap-2 px-3">
        {title ?? <h2 className="text-[13px] font-medium text-foreground">{spec.title}</h2>}
        {!hasScope && allDrafts.length > 0 ? (
          <span className="rounded-full bg-foreground/[0.07] px-1.5 text-2xs font-medium text-chat-ink-secondary tabular-nums">
            {allDrafts.length}
          </span>
        ) : null}
        <div className="ml-auto flex items-center gap-1">
          {queue.entries.length > 0 ? (
            <button
              type="button"
              aria-pressed={showQueued}
              onClick={() => setShowQueued((open) => !open)}
              title={queue.paused ?? undefined}
              className={cn(
                'flex h-6 items-center gap-1 rounded-full px-2.5 text-2xs font-medium transition-colors',
                showQueued
                  ? 'bg-foreground/[0.1] text-foreground'
                  : queue.paused
                    ? 'bg-status-attention-background text-status-attention-ink'
                    : 'text-chat-ink-tertiary hover:text-foreground'
              )}
            >
              {translate('auto.components.commentDrafts.queued.pill', 'Queued')}{' '}
              <span className="tabular-nums">{queue.entries.length}</span>
            </button>
          ) : null}
          <CommentDraftReleaseMenu kind={spec.kind} />
          {allDrafts.length > 0 || showQueued ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-pressed={searchOpen}
              aria-label={translate('auto.components.commentDrafts.search', 'Search drafts')}
              title={translate('auto.components.commentDrafts.search', 'Search drafts')}
              onClick={toggleSearch}
              className={cn(
                searchOpen ? 'bg-foreground/[0.1] text-foreground' : 'text-chat-ink-tertiary'
              )}
            >
              <Search />
            </Button>
          ) : null}
          {allDrafts.length > 0 && !showQueued ? (
            <>
              {viewButton(
                'list',
                translate('auto.components.commentDrafts.viewList', 'List'),
                List
              )}
              {viewButton(
                'stack',
                translate('auto.components.commentDrafts.viewStack', 'Stack'),
                Layers
              )}
            </>
          ) : null}
        </div>
        {hasScope && allDrafts.length > 0 && !showQueued ? (
          <div className="flex items-center gap-0.5">
            {scopeButton(
              false,
              translate('auto.components.commentDrafts.thisProject', 'This project'),
              scoped.length
            )}
            {scopeButton(
              true,
              translate('auto.components.commentDrafts.allProjects', 'All'),
              drafts.length
            )}
          </div>
        ) : null}
        {headerEnd ? <div className="flex items-center">{headerEnd}</div> : null}
      </header>
      {searchOpen ? (
        <div className="relative shrink-0 px-3 pb-2">
          <Input
            autoFocus
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.preventDefault()
                toggleSearch()
              }
            }}
            placeholder={spec.searchPlaceholder}
            aria-label={translate('auto.components.commentDrafts.search', 'Search drafts')}
            className="h-7 pr-7 text-xs"
          />
          {query ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => setQuery('')}
              aria-label={translate('auto.components.commentDrafts.clearSearch', 'Clear search')}
              className="absolute top-0.5 right-3.5 text-chat-ink-tertiary"
            >
              <X />
            </Button>
          ) : null}
        </div>
      ) : null}
      {error ? (
        <p role="status" className="px-3 pb-2 text-xs text-destructive">
          {translate(
            'auto.components.bots.commentDrafts.listFailed',
            'Could not refresh drafts: {{value0}}',
            { value0: error }
          )}
        </p>
      ) : null}
      {showQueued ? (
        <CommentDraftsQueuedList
          feed={queue}
          kind={spec.kind}
          query={query}
          onBack={() => setShowQueued(false)}
        />
      ) : loaded && shown.length === 0 ? (
        <div
          role="status"
          className="flex flex-1 flex-col items-center justify-center gap-1 px-6 pb-12 text-center"
        >
          <spec.EmptyIcon className="mb-1 size-5 text-chat-ink-tertiary" />
          <p className="text-[13px] font-medium text-foreground">
            {searching
              ? translate(
                  'auto.components.commentDrafts.noMatches',
                  'No drafts match "{{value0}}"',
                  {
                    value0: query.trim()
                  }
                )
              : translate('auto.components.bots.commentDrafts.emptyTitle', 'All caught up')}
          </p>
          <p className="text-xs text-chat-ink-tertiary">
            {elsewhere > 0
              ? translate('auto.components.commentDrafts.emptyHere', 'No drafts for this project.')
              : spec.emptyBody}
          </p>
          {elsewhere > 0 ? (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="mt-1"
              onClick={() => setShowAll(true)}
            >
              {translate(
                'auto.components.commentDrafts.showOther',
                'Show {{value0}} from other projects',
                {
                  value0: String(elsewhere)
                }
              )}
            </Button>
          ) : null}
        </div>
      ) : view === 'stack' ? (
        // Keyed by scope so switching This project / All starts at the first draft.
        spec.renderStack(shown, showAll ? 'all' : 'here')
      ) : (
        <div className="scrollbar-sleek min-h-0 flex-1 overflow-y-auto px-1.5 pb-3">
          {spec.renderList(shown)}
        </div>
      )}
      {!showQueued && loaded && shown.length > 0 ? spec.footer?.(shown) : null}
    </section>
  )
}
