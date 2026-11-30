// Shared ActiveCollab project Command list. Workspace binding and the Tasks
// header search both render this so filter + row chrome stay identical.

import type React from 'react'
import { useEffect, useMemo, useState } from 'react'
import type { ActiveCollabProject } from '../../../shared/activecollab-types'
import type { ActiveCollabResult } from '../../../shared/activecollab-api-types'
import { CommandEmpty, CommandGroup, CommandItem, CommandList } from '@/components/ui/command'
import { translate } from '@/i18n/i18n'
import { splitProjectName, suggestProjects } from './activecollab-project-match'

export type ActiveCollabProjectPick = { id: number; name: string }

export function openActiveCollabProjects(
  projects: readonly ActiveCollabProject[] | null,
  excludedIds?: ReadonlySet<number>
): ActiveCollabProject[] {
  return (projects ?? []).filter(
    (project) => !project.isCompleted && !(excludedIds?.has(project.id) ?? false)
  )
}

export function useActiveCollabProjectCatalog(enabled: boolean): {
  projects: ActiveCollabProject[] | null
} {
  const [projects, setProjects] = useState<ActiveCollabProject[] | null>(null)

  useEffect(() => {
    if (!enabled || projects !== null) {
      return
    }
    let cancelled = false
    void window.api.activecollab
      .listProjects()
      .then((result: ActiveCollabResult<ActiveCollabProject[]>) => {
        if (!cancelled && result.ok) {
          setProjects(result.value)
        }
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [enabled, projects])

  return { projects }
}

function ProjectRow({
  project,
  onSelect
}: {
  project: ActiveCollabProject
  onSelect: (project: ActiveCollabProjectPick) => void
}): React.JSX.Element {
  const { number, title } = splitProjectName(project.name)
  const open =
    project.openTaskCount !== null && project.openTaskCount > 0 ? project.openTaskCount : null
  return (
    <CommandItem
      value={`${project.name} ${project.id}`}
      onSelect={() => onSelect({ id: project.id, name: project.name })}
      className="gap-2.5"
    >
      <span className="min-w-0 flex-1 truncate">{title}</span>
      {number ? (
        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{number}</span>
      ) : null}
      {open !== null ? (
        <span
          className="min-w-7 shrink-0 rounded-full bg-foreground/[0.06] px-1.5 text-center text-2xs leading-5 text-muted-foreground tabular-nums"
          title={translate(
            'auto.components.right.sidebar.tasks.open_tasks',
            '{{value0}} open tasks',
            {
              value0: open
            }
          )}
        >
          {open}
        </span>
      ) : null}
    </CommandItem>
  )
}

export function ActiveCollabProjectCommandList({
  projects,
  excludedIds,
  suggestFor,
  className = 'max-h-72',
  onSelect
}: {
  projects: ActiveCollabProject[] | null
  excludedIds?: ReadonlySet<number>
  /** Repo or folder name; projects sharing its words are offered first. */
  suggestFor?: string | null
  className?: string
  onSelect: (project: ActiveCollabProjectPick) => void
}): React.JSX.Element {
  const available = useMemo(
    () => openActiveCollabProjects(projects, excludedIds),
    [excludedIds, projects]
  )
  const suggested = useMemo(() => suggestProjects(available, suggestFor), [available, suggestFor])
  const rest = useMemo(() => {
    const ids = new Set(suggested.map((project) => project.id))
    return available.filter((project) => !ids.has(project.id))
  }, [available, suggested])

  return (
    <CommandList className={className}>
      <CommandEmpty>
        {projects === null
          ? translate('auto.components.chat.workspaceDialog.acProjectLoading', 'Loading projects…')
          : translate(
              'auto.components.chat.workspaceDialog.acProjectEmpty',
              'No matching projects.'
            )}
      </CommandEmpty>
      {suggested.length > 0 ? (
        <>
          <CommandGroup
            heading={translate('auto.components.right.sidebar.tasks.suggested', 'Suggested')}
          >
            {suggested.map((project) => (
              <ProjectRow key={project.id} project={project} onSelect={onSelect} />
            ))}
          </CommandGroup>
          <CommandGroup
            heading={translate('auto.components.right.sidebar.tasks.all_projects', 'All projects')}
          >
            {rest.map((project) => (
              <ProjectRow key={project.id} project={project} onSelect={onSelect} />
            ))}
          </CommandGroup>
        </>
      ) : (
        rest.map((project) => <ProjectRow key={project.id} project={project} onSelect={onSelect} />)
      )}
    </CommandList>
  )
}
