import type {
  ActiveCollabNotificationStyle,
  NotificationDispatchRequest,
  NotificationEventSource
} from '../../shared/types'

const NOTIFICATION_AGENT_LABEL_MAX_LENGTH = 40
const NOTIFICATION_TITLE_CONTEXT_MAX_LENGTH = 80
const NOTIFICATION_BODY_PREVIEW_MAX_LENGTH = 180

const AGENT_TYPE_LABELS: Readonly<Record<string, string>> = {
  claude: 'Claude',
  openclaude: 'OpenClaude',
  codex: 'Codex',
  gemini: 'Gemini',
  antigravity: 'Antigravity',
  opencode: 'OpenCode',
  cursor: 'Cursor',
  aider: 'Aider',
  pi: 'Pi',
  omp: 'OMP',
  droid: 'Droid',
  grok: 'Grok',
  hermes: 'Hermes'
}

export function buildNotificationOptions(
  args: NotificationDispatchRequest,
  activeCollabStyle: ActiveCollabNotificationStyle = 'detailed'
): {
  title: string
  body: string
  silent?: boolean
  sound?: string
} {
  if (args.source === 'terminal-bell') {
    return {
      title: `Bell in ${args.worktreeLabel ?? 'workspace'}`,
      body: args.repoLabel ? `${args.repoLabel} · Attention requested` : 'Attention requested'
    }
  }

  if (args.source === 'site-run-complete') {
    const run = args.siteRun
    const verb = run?.group === 'deploy' ? 'Deploy' : 'Import'
    const outcome = run?.status === 'succeeded' ? 'finished' : (run?.status ?? 'ended')
    return {
      title: `${verb} ${outcome}: ${run?.siteName ?? 'site'}`,
      body: run?.environment ? `Environment: ${run.environment}` : 'WordPress site run'
    }
  }

  // Before the generic activecollab- branch: this one carries no task payload to describe.
  if (args.source === 'activecollab-auth') {
    return {
      title: 'ActiveCollab needs to reconnect',
      body: 'The instance rejected the saved sign-in, so Muster has stopped contacting it. Open Muster and choose Re-authenticate.'
    }
  }

  // Also before the generic branch: a summary has a count, not a task.
  if (args.activeCollabSummary && args.source.startsWith('activecollab-')) {
    return {
      title: describeActiveCollabSummary(args.source, args.activeCollabSummary.count),
      body: 'ActiveCollab'
    }
  }

  if (args.source.startsWith('activecollab-')) {
    return buildActiveCollabNotificationOptions(args, activeCollabStyle)
  }

  if (args.source === 'test') {
    return {
      title: 'Muster notifications are on',
      body: 'This is a test notification from Muster.'
    }
  }

  if (args.chatThread) {
    return buildChatThreadNotificationOptions(args.source, args.chatThread)
  }

  const richOptions = buildAgentTaskCompleteNotificationOptions(args)
  if (richOptions) {
    return richOptions
  }

  return buildAgentTaskCompleteFallbackNotificationOptions(args)
}

/**
 * Two shapes, because "which task is this?" and "what happened?" are not equally urgent to
 * everyone.
 *
 * `detailed` leads with the change and names the project: a macOS banner truncates the tail, so
 * putting the change first is what tells someone juggling five projects whether to look now.
 * `minimal` leads with the task name and drops the project entirely, for the single-project case
 * where the project line is the same string every time and the change reads fine as a subtitle.
 */
function buildActiveCollabNotificationOptions(
  args: NotificationDispatchRequest,
  style: ActiveCollabNotificationStyle
): {
  title: string
  body: string
} {
  const task = args.activeCollab
  const name = normalizeNotificationText(task?.taskName, NOTIFICATION_TITLE_CONTEXT_MAX_LENGTH)
  const taskName = name.length > 0 ? name : 'a task'
  const project = normalizeNotificationText(
    task?.projectName,
    NOTIFICATION_TITLE_CONTEXT_MAX_LENGTH
  )
  const change = describeActiveCollabChange(args)
  if (style === 'minimal') {
    return { title: taskName, body: change }
  }
  const body = project.length > 0 ? project : 'ActiveCollab'
  if (args.source === 'activecollab-assigned') {
    return {
      title: `${change}: ${taskName}`,
      body: task?.duePhrase ? `${body} · ${task.duePhrase}` : body
    }
  }
  return { title: `${change}: ${taskName}`, body }
}

/** One coalesced line for a storm-capped poll: the kind and how many, never task names. */
function describeActiveCollabSummary(source: NotificationEventSource, count: number): string {
  if (source === 'activecollab-comments') {
    return `New comments on ${count} tasks`
  }
  if (source === 'activecollab-due') {
    return `${count} tasks due or overdue`
  }
  if (source === 'activecollab-updated') {
    return `${count} tasks updated`
  }
  if (source === 'activecollab-mention') {
    return `You were mentioned on ${count} tasks`
  }
  return `${count} tasks assigned to you`
}

/** The one phrase both styles agree on: what actually happened to the task. */
function describeActiveCollabChange(args: NotificationDispatchRequest): string {
  if (args.source === 'activecollab-comments') {
    const count = args.activeCollab?.newComments ?? 1
    return `${count} new comment${count === 1 ? '' : 's'}`
  }
  if (args.source === 'activecollab-due') {
    return args.activeCollab?.duePhrase ?? 'Due soon'
  }
  if (args.source === 'activecollab-updated') {
    return 'Task updated'
  }
  if (args.source === 'activecollab-mention') {
    return 'Mentioned you'
  }
  return 'Assigned to you'
}

function buildAgentTaskCompleteNotificationOptions(
  args: NotificationDispatchRequest
): { title: string; body: string } | null {
  if (!hasAgentNotificationSnapshot(args)) {
    return null
  }

  const agentLabel = formatNotificationAgentLabel(args.agentType)
  const worktreeContext = formatNotificationWorktreeContext(args)
  const statusText =
    args.agentState === 'blocked' || args.agentState === 'waiting'
      ? 'needs input'
      : args.agentState === 'done' && args.agentInterrupted
        ? 'stopped'
        : 'finished'

  return {
    title: `${worktreeContext} - ${agentLabel} ${statusText}`,
    body: buildAgentTaskCompleteRichBody(args) ?? `${agentLabel} ${statusText}.`
  }
}

function formatNotificationWorktreeContext(args: NotificationDispatchRequest): string {
  const worktreeLabel = normalizeNotificationText(
    args.worktreeLabel,
    NOTIFICATION_TITLE_CONTEXT_MAX_LENGTH
  )
  const repoLabel = normalizeNotificationText(args.repoLabel, NOTIFICATION_TITLE_CONTEXT_MAX_LENGTH)
  if (args.hasMultipleActiveRepos && repoLabel && worktreeLabel) {
    return normalizeNotificationText(
      `${repoLabel} / ${worktreeLabel}`,
      NOTIFICATION_TITLE_CONTEXT_MAX_LENGTH
    )
  }
  return worktreeLabel || repoLabel || 'workspace'
}

function hasAgentNotificationSnapshot(args: NotificationDispatchRequest): boolean {
  return Boolean(
    args.agentType ||
    args.agentState ||
    args.agentPrompt ||
    args.agentToolName ||
    args.agentToolInput ||
    args.agentLastAssistantMessage ||
    args.agentInterrupted
  )
}

function buildAgentTaskCompleteRichBody(args: NotificationDispatchRequest): string | null {
  const assistantMessage = normalizeNotificationText(
    args.agentLastAssistantMessage,
    NOTIFICATION_BODY_PREVIEW_MAX_LENGTH
  )
  if (assistantMessage) {
    return assistantMessage
  }

  const toolName = normalizeNotificationText(args.agentToolName, 60)
  const toolInput = normalizeNotificationText(
    args.agentToolInput,
    NOTIFICATION_BODY_PREVIEW_MAX_LENGTH
  )
  if (toolName && toolInput) {
    return `Using ${toolName}: ${toolInput}`
  }
  if (toolName) {
    return `Using ${toolName}`
  }
  if (toolInput) {
    return `Tool input: ${toolInput}`
  }

  return null
}

function buildChatThreadNotificationOptions(
  source: NotificationEventSource,
  thread: NonNullable<NotificationDispatchRequest['chatThread']>
): { title: string; body: string } {
  const name =
    normalizeNotificationText(thread.title, NOTIFICATION_TITLE_CONTEXT_MAX_LENGTH) || 'Chat'
  const detail = normalizeNotificationText(thread.detail, NOTIFICATION_BODY_PREVIEW_MAX_LENGTH)
  if (source === 'agent-needs-input') {
    return { title: `Claude needs you: ${name}`, body: detail || 'Waiting for your answer.' }
  }
  return { title: `Chat finished: ${name}`, body: detail || 'Claude finished working.' }
}

function buildAgentTaskCompleteFallbackNotificationOptions(args: NotificationDispatchRequest): {
  title: string
  body: string
} {
  return {
    title: `Task complete in ${args.worktreeLabel ?? 'workspace'}`,
    body: buildAgentTaskCompleteFallbackBody(args)
  }
}

function buildAgentTaskCompleteFallbackBody(args: NotificationDispatchRequest): string {
  return args.repoLabel
    ? `${args.repoLabel}${args.terminalTitle ? ` · ${args.terminalTitle}` : ''}`
    : (args.terminalTitle ?? 'A coding agent finished working.')
}

function formatNotificationAgentLabel(agentType: string | null | undefined): string {
  const normalized = normalizeNotificationText(agentType, NOTIFICATION_AGENT_LABEL_MAX_LENGTH)
  if (!normalized || normalized === 'unknown') {
    return 'Agent'
  }
  return AGENT_TYPE_LABELS[normalized] ?? normalized
}

function normalizeNotificationText(value: string | null | undefined, maxLength: number): string {
  const normalized = value?.replace(/\s+/g, ' ').trim() ?? ''
  if (normalized.length <= maxLength) {
    return normalized
  }
  const truncated = normalized.slice(0, maxLength - 1)
  const lastCode = truncated.charCodeAt(truncated.length - 1)
  const safeTruncated =
    lastCode >= 0xd800 && lastCode <= 0xdbff ? truncated.slice(0, -1) : truncated
  return `${safeTruncated}…`
}
