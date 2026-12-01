// Post, with a menu of people to hand the task to: quick picks first, then anyone on the project.
// Timed release relabels it "Queue post"; "Confirm before posting" swaps in a tick/cross prompt first.
import { ChevronDown, LoaderCircle } from 'lucide-react'
import type React from 'react'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { ButtonGroup } from '@/components/ui/button-group'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { translate } from '@/i18n/i18n'
import { useAppStore } from '@/store'
import type { BotsHandBackPerson } from '../../../../shared/bots-comment-draft-types'
import {
  CONFIRM_MS,
  DraftConfirmPrompt as ConfirmPrompt,
  releaseHint
} from '../comment-drafts/DraftConfirmPrompt'
import { useCommentDraftReleasePrefs } from '../comment-drafts/use-comment-draft-release-settings'
import type { HandBackTo } from './bots-comment-draft-post-action'
import {
  reassignCandidates,
  rememberReassign,
  rememberedReassign
} from './bots-draft-reassign-candidates'
import { BotsReassignMemberMenu } from './BotsReassignMemberMenu'
import { loadTaskSubscribers } from './bots-draft-task-subscribers'

type Armed = { handBackTo?: HandBackTo }

export function BotsCommentDraftPostButton({
  label,
  ariaLabel,
  size,
  variant = 'default',
  busy,
  disabled,
  projectId,
  taskId,
  handBackPeople,
  getBodyHtml,
  onPost
}: {
  label: string
  /** Fuller name for assistive tech, e.g. how many files go with it. */
  ariaLabel?: string
  size: 'xs' | 'sm'
  variant?: 'default' | 'secondary'
  busy: boolean
  disabled: boolean
  projectId: number
  taskId: number
  handBackPeople: readonly BotsHandBackPerson[] | undefined
  /** Read when the menu opens, so a mention typed a moment ago is offered. */
  getBodyHtml: () => string
  onPost: (handBackTo?: HandBackTo) => void
}): React.JSX.Element {
  const spinner = size === 'xs' ? 'size-3.5' : 'size-4'
  const selfId = useAppStore((s) => s.activeCollabStatus.connection?.userId ?? null)
  const prefs = useCommentDraftReleasePrefs()
  const timed = prefs.release.mode !== 'instant'
  const [candidates, setCandidates] = useState<HandBackTo[]>([])
  const [armed, setArmed] = useState<Armed | null>(null)

  const openRef = useRef(false)

  useEffect(() => {
    if (!armed) {
      return
    }
    const timer = setTimeout(() => setArmed(null), CONFIRM_MS)
    return () => clearTimeout(timer)
  }, [armed])

  const onOpenChange = (open: boolean): void => {
    openRef.current = open
    if (!open) {
      return
    }
    const build = (subscribers: readonly HandBackTo[]): HandBackTo[] =>
      reassignCandidates({
        remembered: rememberedReassign(projectId),
        bodyHtml: getBodyHtml(),
        handBackPeople: handBackPeople ?? [],
        subscribers,
        selfId
      })
    setCandidates(build([]))
    void loadTaskSubscribers(projectId, taskId).then((subscribers) => {
      if (openRef.current && subscribers.length > 0) {
        setCandidates(build(subscribers))
      }
    })
  }

  const send = (handBackTo?: HandBackTo): void => {
    setArmed(null)
    onPost(handBackTo)
  }

  const request = (handBackTo?: HandBackTo): void => {
    if (prefs.confirm) {
      setArmed({ handBackTo })
      return
    }
    send(handBackTo)
  }

  const reassign = (person: HandBackTo): void => {
    rememberReassign(projectId, person)
    request(person)
  }

  const postLabel = timed
    ? translate('auto.components.commentDrafts.release.queuePost', 'Queue post')
    : label

  if (armed) {
    const name = armed.handBackTo?.name
    const question = name
      ? timed
        ? translate(
            'auto.components.commentDrafts.askQueueReassign',
            'Queue and reassign to {{value0}}?',
            {
              value0: name
            }
          )
        : translate(
            'auto.components.commentDrafts.askReassign',
            'Post and reassign to {{value0}}?',
            {
              value0: name
            }
          )
      : timed
        ? translate('auto.components.commentDrafts.askQueue', 'Queue this post?')
        : translate('auto.components.commentDrafts.askPost', 'Post this comment?')
    const confirmLabel = name
      ? translate(
          'auto.components.commentDrafts.confirmReassign',
          'Confirm reassign to {{value0}}',
          {
            value0: name
          }
        )
      : timed
        ? translate('auto.components.commentDrafts.confirmQueue', 'Confirm queue')
        : translate('auto.components.commentDrafts.confirmPost', 'Confirm post')
    return (
      <ConfirmPrompt
        question={question}
        confirmLabel={confirmLabel}
        size={size}
        onConfirm={() => send(armed.handBackTo)}
        onCancel={() => setArmed(null)}
      />
    )
  }

  return (
    <DropdownMenu modal={false} onOpenChange={onOpenChange}>
      <ButtonGroup className="duration-150 animate-in fade-in-0 motion-reduce:animate-none">
        <Button
          type="button"
          size={size}
          variant={variant}
          disabled={disabled}
          aria-label={timed ? postLabel : ariaLabel}
          title={timed ? releaseHint(prefs.release) : undefined}
          onClick={() => request()}
        >
          {busy ? <LoaderCircle className={`${spinner} animate-spin`} /> : null}
          {postLabel}
        </Button>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            size={size === 'xs' ? 'icon-xs' : 'icon-sm'}
            variant={variant}
            disabled={disabled}
            aria-label={translate(
              'auto.components.bots.commentDrafts.moreOptions',
              'More post options'
            )}
          >
            <ChevronDown className="size-3.5" />
          </Button>
        </DropdownMenuTrigger>
      </ButtonGroup>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => request()}>
          {timed
            ? translate('auto.components.commentDrafts.release.queuePost', 'Queue post')
            : translate('auto.components.bots.commentDrafts.post', 'Post')}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {candidates.map((person) => (
          <DropdownMenuItem key={person.userId} onSelect={() => reassign(person)}>
            {timed
              ? translate(
                  'auto.components.commentDrafts.release.queuePostReassign',
                  'Queue post & reassign to {{value0}}',
                  { value0: person.name }
                )
              : translate(
                  'auto.components.bots.commentDrafts.postReassign',
                  'Post & reassign to {{value0}}',
                  { value0: person.name }
                )}
          </DropdownMenuItem>
        ))}
        {candidates.length > 0 ? <DropdownMenuSeparator /> : null}
        <BotsReassignMemberMenu projectId={projectId} selfId={selfId} onPick={reassign} />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
