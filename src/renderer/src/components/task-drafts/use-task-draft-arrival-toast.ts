// A toast when an agent or bot queues a task draft, with Review to open it in the Tasks tab.
import { ListPlus } from 'lucide-react'
import { createElement, useEffect, useRef } from 'react'
import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { taskDraftSourceName } from '../../../../shared/task-draft-types'
import { ActionToast } from '../toasts/ActionToast'
import { openTaskDraftsTab } from './task-draft-navigation'
import { useTaskDrafts } from './task-drafts-feed'

export function useTaskDraftArrivalToast(): void {
  // Subscribing keeps the feed live while the Tasks tab is closed.
  const feed = useTaskDrafts(null)
  const known = useRef<Set<string> | null>(null)
  useEffect(() => {
    if (!feed.loaded) {
      return
    }
    const ids = new Set(feed.drafts.map((draft) => draft.id))
    // The first load is what was already waiting, not news.
    const previous = known.current
    // Seen ids accumulate, so a draft coming back from the queue is not announced again.
    known.current = new Set([...(previous ?? []), ...ids])
    if (!previous) {
      return
    }
    const arrived = feed.drafts.filter(
      (draft) => !previous.has(draft.id) && draft.editedBy === 'agent' && draft.version === 1
    )
    const first = arrived[0]
    if (!first) {
      return
    }
    toast.custom(
      (id) =>
        createElement(ActionToast, {
          toastId: id,
          icon: createElement(ListPlus, { className: 'size-4', 'aria-hidden': true }),
          eyebrow: translate('auto.components.taskDrafts.arrived', '{{value0}} drafted a task', {
            value0: taskDraftSourceName(first.source)
          }),
          title: first.name,
          meta:
            arrived.length > 1
              ? translate('auto.components.commentDrafts.toastMore', '+{{value0}} more', {
                  value0: arrived.length - 1
                })
              : undefined,
          primaryLabel: translate('auto.components.commentDrafts.review', 'Review'),
          onPrimary: () => openTaskDraftsTab(first.id),
          secondaryLabel: translate('auto.components.commentDrafts.later', 'Later')
        }),
      { duration: 10_000 }
    )
  }, [feed.loaded, feed.drafts])
}
