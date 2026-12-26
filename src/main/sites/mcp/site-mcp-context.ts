// The engine seam every MCP tool codes against.
//
// Types only, and deliberately so: the tool table imports this with `import type`, so a unit test
// can drive all 24 tools against a fake Store without dragging Electron, the OS keychain or the
// run service into the module graph. The real binding lives in site-mcp-engine.ts.
//
// Nothing here exposes a secret value. `hasSshSecret` is a presence probe because that is all the
// run guard needs (site-run-plan.ts), and it is all an agent is ever allowed to learn.

import type { SiteActiveRun, SiteRun, SiteRunLogPage } from '../../../shared/site-run-types'
import type { SiteEnvironmentPatches } from '../site-environment-patches'
import type { Site, SiteCustomStep, SiteRunGroup, SiteSummary } from '../../../shared/site-types'
import type { SiteRunConfig, SiteSshSession } from '../pipeline-contract'
import type { AcfStateStore } from '../wp-acf-state-store'
import type { PlanAnnotationOpenInput } from '../../../shared/plan-annotation-types'
import type { PlanReviewOutcome } from './site-mcp-plan-bridge'
import type { GlobalSettings } from '../../../shared/types'
import type { ProjectPagesAgentAccess } from '../../../shared/agent-capabilities'
import type { ProjectPagesToolOp } from '../../project-pages/project-pages-tool-ops'
import type { ProjectToolAgentOp } from '../../../shared/project-tool-agent-op-names'
import type {
  SiteSetupApprovalDecision,
  SiteSetupApprovalInput,
  SiteSetupApprovalOutcome
} from '../../../shared/site-setup-approval-types'
import type { SiteSetupReadOp, SiteSetupWriteOp } from '../../../shared/site-setup-bridge-ops'

/** The subset of Store the tools touch. The real Store satisfies this structurally. */
export type SiteMcpStore = {
  listSites: () => Site[]
  getSite: (siteId: string) => Site | null
  findSiteByPath: (sitePath: string) => Site | null
  updateSite: (siteId: string, updates: Partial<Omit<Site, 'id'>>) => Site | null
  /** Optional: lets a write land on a site this process only learned about from disk. */
  upsertSite?: (site: Site) => Site
  /** Shared step library, if this store carries one. The context wraps these for tools. */
  getSiteStepLibrary?: () => SiteCustomStep[]
  setSiteStepLibrary?: (steps: readonly SiteCustomStep[]) => void
  /** Read fresh, so a toggle in the GUI reaches a server that is already running. */
  getSettings?: () => Pick<
    GlobalSettings,
    | 'agentCapabilitySiteSetup'
    | 'agentCapabilityAllSiteTools'
    | 'experimentalProjectPages'
    | 'agentCapabilityProjectPages'
  > | null
}

/** ocsites' get_git_status payload, snake_cased to keep existing agent prompts working. */
export type SiteGitStatus = {
  branch: string
  detached_head: boolean
  remote_url: string
  has_upstream: boolean
  ahead: number
  behind: number
  last_commit: string
  dirty: boolean
  dirty_file_count: number
}

export type SiteMcpStartRunRequest = {
  siteId: string
  siteName: string
  group: SiteRunGroup
  environment: string
  branch: string | null
}

export type SiteMcpContext = {
  /** The agent's working directory — resolves an omitted `site` to the checkout it is editing. */
  cwd: string
  store: SiteMcpStore
  /** Opens a plan for human review in the GUI. Rejects when no window is running. */
  annotatePlan: SiteMcpAnnotatePlan
  /**
   * Reports that a long call is still alive, when the client asked to be kept informed.
   *
   * Absent whenever the request carried no progress token, so a tool must treat it as optional
   * rather than assume anyone is listening.
   */
  progress?: (update: { message: string; progress: number }) => void
  collectPlanReview: SiteMcpCollectPlanReview
  /** The opt-in "Let agents create and set up projects" setting. Off hides every write tool. */
  siteSetupEnabled: () => boolean
  /** The "Show agents every site tool" setting. False lists the everyday tools plus show_tools. */
  allToolsListed?: () => boolean
  /** Tool groups this session opened with show_tools. */
  shownToolGroups?: Set<string>
  /** Tells the client to read tools/list again. */
  announceToolsChanged?: () => void
  /** Stages an approval card in the GUI. A decision is set when the site is already approved. */
  requestSetupApproval: (
    input: SiteSetupApprovalInput
  ) => Promise<{ requestId: string; decision: SiteSetupApprovalDecision | null }>
  collectSetupApproval: (args: {
    requestId: string
    waitMs: number
  }) => Promise<SiteSetupApprovalOutcome>
  /** Comment draft tools, answered by the GUI's draft store. Absent in tests and old transports. */
  commentDraftTool?: (
    op: 'queue' | 'list' | 'amend' | 'discard',
    args: Record<string, unknown>
  ) => Promise<unknown>
  /** Task draft tools, answered by the GUI's task draft store. Absent in tests and old transports. */
  taskDraftTool?: (
    op: 'queue_task' | 'list_tasks' | 'amend_task' | 'discard_task',
    args: Record<string, unknown>
  ) => Promise<unknown>
  /** Agents' Pages access from settings. Absent = off. */
  projectPagesAccess?: () => ProjectPagesAgentAccess
  /** Pages tools, answered by the GUI's page store. Absent in tests and old transports. */
  projectPagesTool?: (op: ProjectPagesToolOp, args: Record<string, unknown>) => Promise<unknown>
  /** Requests and Lighthouse tools, answered by the GUI. Absent in tests and old transports. */
  projectToolOp?: (op: ProjectToolAgentOp, args: Record<string, unknown>) => Promise<unknown>
  /** A read-only setup lookup the GUI answers (projects, clone sources, stacks). Needs Muster open. */
  readSetup: (op: SiteSetupReadOp, args: Record<string, unknown>) => Promise<unknown>
  /** Runs an approved setup write in the GUI, which spends `approvalId` before acting. */
  writeSetup: (
    op: SiteSetupWriteOp,
    approvalId: string,
    args: Record<string, unknown>
  ) => Promise<unknown>
  /**
   * Applies a site write. Prefer this over `store.updateSite`: when the GUI is
   * running it owns the live state, and a direct disk write here is reverted by
   * the GUI's next whole-state save (and ignored by runs it starts).
   */
  updateSite: (
    siteId: string,
    updates: Partial<Omit<Site, 'id'>>,
    /** Per-environment edits, merged into the live record by whichever process holds it. */
    environmentPatches?: SiteEnvironmentPatches
  ) => Promise<Site | null>
  /** Shared step library, read fresh. Absent on a transport that does not carry it. */
  getStepLibrary?: () => SiteCustomStep[]
  /**
   * Writes the shared step library. Async for the same reason as updateSite: when the GUI is
   * running the write goes through it, because a direct disk write here loses to the GUI's next
   * whole-state save.
   */
  setStepLibrary?: (steps: readonly SiteCustomStep[]) => Promise<void>
  /**
   * Token-addressed undo and snapshot records for the ACF tools. Absent on a transport that keeps
   * no state, which is why every caller degrades instead of assuming a token can be issued.
   */
  acfState?: AcfStateStore
  summarize: (site: Site) => Promise<SiteSummary>
  summarizeAll: (sites: Site[]) => Promise<SiteSummary[]>
  /** Presence only. A run is blocked on a missing credential; the value never leaves the host. */
  hasSshSecret: (siteId: string, environment: string) => boolean
  /** Carries stored secrets to a new environment name. Values pass through the store, never here. */
  copyEnvironmentSecrets: (siteId: string, from: string, to: string) => void | Promise<void>
  deleteEnvironmentSecrets: (siteId: string, environment: string) => void | Promise<void>
  /** Null when the checkout is not a git repository or is unreadable. */
  gitStatus: (sitePath: string) => Promise<SiteGitStatus | null>
  listRuns: (siteId: string, limit: number) => SiteRun[]
  readRunLog: (siteId: string, runId: string, maxLines: number) => SiteRunLogPage
  listActiveRuns: () => SiteActiveRun[]
  startRun: (request: SiteMcpStartRunRequest) => SiteRun
  cancelRun: (runId: string) => boolean
  /**
   * Opens an SSH session against one environment. Injected for the same reason the pipelines
   * inject theirs: the tool table's tests drive every tool without touching a socket.
   */
  openSshSession: (config: SiteRunConfig, signal: AbortSignal) => Promise<SiteSshSession>
  /**
   * Aborts every in-flight run and waits for it to unwind. The host that spawned this server can
   * close the pipe mid-deploy, and exiting without this orphans the ssh/mysqldump grandchildren
   * the run engine goes to some trouble to tree-kill.
   */
  shutdownRuns: () => Promise<void>
}

/** The JSON Schema subset every tool advertises. Objects only, closed, so a model cannot guess. */
export type SiteMcpJsonSchema = {
  type: 'object'
  properties: Record<string, unknown>
  required: string[]
  additionalProperties: false
}

/** Opens a plan in the running GUI and returns its review id and round, without waiting. */
export type SiteMcpAnnotatePlan = (
  request: PlanAnnotationOpenInput
) => Promise<{ requestId: string; round: number; pageId?: string }>

/**
 * Collects a verdict, parking for at most `waitMs`.
 *
 * Why the caller picks the wait: only it knows its client's request timeout, and a tool call that
 * outlives that timeout is cancelled with the review still open.
 */
export type SiteMcpCollectPlanReview = (args: {
  reviewId: string
  waitMs: number
}) => Promise<PlanReviewOutcome>

export type SiteMcpTool = {
  name: string
  description: string
  inputSchema: SiteMcpJsonSchema
  /**
   * Runs off the server's serialized dispatch chain.
   *
   * Why: calls are answered strictly in arrival order so a client never sees them interleave, but a
   * tool that waits on a human holds that chain for as long as the human takes — stalling every
   * later call, including read-only ones. Only set this for tools whose latency is a person.
   */
  concurrent?: boolean
  /** Hidden from agents unless "Let agents create and set up projects" is on. */
  requiresSiteSetup?: boolean
  /** Hidden unless the Pages agent capability allows this level. */
  pagesAccess?: 'read' | 'write'
  run: (context: SiteMcpContext, args: Record<string, unknown>) => Promise<unknown>
}
