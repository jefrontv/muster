// Post, with a menu of people to hand the task to: quick picks first, then anyone on the project.
import { ChevronDown, LoaderCircle } from 'lucide-react'
import type React from 'react'
import { useRef, useState } from 'react'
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
import type { HandBackTo } from './bots-comment-draft-post-action'
import {
  reassignCandidates,
  rememberReassign,
  rememberedReassign
} from './bots-draft-reassign-candidates'
import { BotsReassignMemberMenu } from './BotsReassignMemberMenu'
import { loadTaskSubscribers } from './bots-draft-task-subscribers'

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
  const [candidates, setCandidates] = useState<HandBackTo[]>([])

  const openRef = useRef(false)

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

  const reassign = (person: HandBackTo): void => {
    rememberReassign(projectId, person)
    onPost(person)
  }

  return (
    <DropdownMenu modal={false} onOpenChange={onOpenChange}>
      <ButtonGroup>
        <Button
          type="button"
          size={size}
          variant={variant}
          disabled={disabled}
          aria-label={ariaLabel}
          onClick={() => onPost()}
        >
          {busy ? <LoaderCircle className={`${spinner} animate-spin`} /> : null}
          {label}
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
        <DropdownMenuItem onSelect={() => onPost()}>
          {translate('auto.components.bots.commentDrafts.post', 'Post')}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {candidates.map((person) => (
          <DropdownMenuItem key={person.userId} onSelect={() => reassign(person)}>
            {translate(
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
