import { registerSubagentTranscriptHandler } from '../native-chat/claude-subagent-transcript'
import { app } from 'electron'
import { registerAppHandlers } from './app'
import { registerCliHandlers } from './cli'
import { registerProjectPagesHandlers } from './project-pages'
import { registerProjectToolDataHandlers } from './project-tool-data'
import { registerLighthouseHandlers } from './lighthouse'
import { registerPreflightHandlers } from './preflight'
import type { Store } from '../persistence'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import type { StatsCollector } from '../stats/collector'
import { registerFilesystemHandlers } from './filesystem'
import type { CommitMessageAgentEnvironmentResolvers } from '../text-generation/commit-message-agent-environment'
import { registerFilesystemWatcherHandlers } from './filesystem-watcher'
import { registerClaudeUsageHandlers } from './claude-usage'
import { registerCodexUsageHandlers } from './codex-usage'
import { registerOpenCodeUsageHandlers } from './opencode-usage'
import { registerGitHubHandlers } from './github'
import { registerGitLabHandlers } from './gitlab'
import { registerHostedReviewHandlers } from './hosted-review'
import { registerLinearHandlers } from './linear'
import { registerJiraHandlers } from './jira'
import { registerActiveCollabHandlers } from './activecollab'
import { registerFeedbackHandlers } from './feedback'
import { installDefaultAgentSkillsOnStartup } from '../skills/default-skill-install'
import { registerCrashReportingHandlers } from './crash-reporting'
import { registerExportHandlers } from './export'
import { registerStatsHandlers } from './stats'
import { registerMemoryHandlers } from './memory'
import { registerRateLimitHandlers } from './rate-limits'
import { registerRuntimeHandlers } from './runtime'
import { registerRuntimeEnvironmentHandlers } from './runtime-environments'
import { registerEphemeralVmHandlers } from './ephemeral-vm'
import { registerAiVaultHandlers } from './ai-vault'
import { registerNativeChatHandlers } from './native-chat'
import { registerNotificationHandlers } from './notifications'
import { registerNotebookHandlers } from './notebook'
import { registerOnboardingHandlers } from './onboarding'
import { registerWhatsNewHandlers } from './whats-new'
import { registerDashboardPopoutHandlers } from './dashboard-popout'
import { registerTerminalPreviewHandlers } from './terminal-preview'
import { registerDeveloperPermissionHandlers } from './developer-permissions'
import { setTrustedBrowserRendererWebContentsId, setAgentBrowserBridgeRef } from './browser'
import { registerSessionHandlers } from './session'
import { registerSettingsHandlers } from './settings'
import { registerSettingsTransferHandlers } from './settings-transfer'
import { registerDiagnosticsHandlers } from './diagnostics'
import { registerSkillsHandlers } from './skills'
import { registerExtensionHandlers } from './extensions'
import { runExtensionAutoUpdates } from '../extensions/auto-update-runner'
import { registerWorkspaceSpaceHandlers } from './workspace-space'
import { registerSiteHandlers } from './sites'
import { registerCommitPipelinesHandlers } from './commit-pipelines'
import { registerSiteDbSnapshotHandlers } from './site-db-snapshots'
import { registerChatModeHandlers } from './chat-mode'
import { registerChatConnectorHandlers } from './chat-connector'
import { registerPlanAnnotationHandlers } from './plan-annotation'
import { registerSiteSetupApprovalHandlers } from './site-setup-approval'
import { registerSiteSetupAgentHandlers } from './site-setup-agent'
import { registerChatThreadStreamHandlers } from './chat-thread-stream'
import { registerBotsHandlers } from './bots'
import { registerChatEngineHandlers } from './chat-engine'
import { registerChatThreadTitleHandlers } from './chat-thread-title'
import { registerSiteRunHandlers } from './site-runs'
import { registerSiteImportLargeFileHandlers } from './site-import-large-files'
import { registerSiteRootsHandlers } from './site-roots'
import { registerSiteStackHandlers } from './site-stacks'
import { registerSiteToolHandlers } from './site-tools'
import { registerBitbucketAuthHandlers } from './bitbucket-auth'
import { registerSiteBindHandlers } from './site-bind'
import { registerSiteCloneSourceHandlers } from './site-clone-sources'
import { registerRepoHeadBranchHandlers } from './repo-head-branch'
import { registerRemoteBranchesHandlers } from './remote-branches'
import { registerSiteSetupHandlers } from './site-setup'
import { registerLocalWpCertHandlers } from './localwp-cert'
import { registerSiteMcpHandlers } from './site-mcp'
import { registerActiveCollabMcpHandlers } from './activecollab-mcp'
import { registerWorkspacePortHandlers } from './workspace-ports'
import { registerLocalhostWorktreeLabelHandlers } from './localhost-worktree-labels'
import { registerAutomationHandlers } from './automations'
import { registerKeybindingHandlers } from './keybindings'
import { registerTelemetryHandlers } from './telemetry'
import { registerBrowserHandlers } from './browser'
import { browserSessionRegistry } from '../browser/browser-session-registry'
import { registerBrowserExtensionSettingsBridge } from '../browser/browser-extension-service'
import { registerWordPressLoginSettingsBridge } from '../browser/bundled-extension-service'
import { registerShellHandlers } from './shell'
import { registerPetHandlers } from './pet'
import { registerUIHandlers, setTrustedUIRendererWebContentsId } from './ui'
import { registerSpeechHandlers } from './speech'
import { registerTerminalRenderDesyncEvidenceHandler } from './terminal-render-desync-evidence'
import { registerOrcaProfileHandlers } from './orca-profiles'
import { registerCodexAccountHandlers } from './codex-accounts'
import { registerAgentHookHandlers } from './agent-hooks'
import { registerCodexConfigSyncHandlers } from './codex-config-sync'
import { getPtyIdForPaneKey } from './pty'
import { registerAgentTrustHandlers } from './agent-trust'
import { registerClaudeAccountHandlers } from './claude-accounts'
import { registerMiniMaxCredentialsHandlers } from './minimax-credentials'
import { registerGrokAccountHandlers } from './grok-accounts'
import { registerUpdaterHandlers } from '../window/attach-main-window-services'
import {
  registerClipboardHandlers,
  setTrustedClipboardRendererWebContentsId
} from '../window/clipboard-ipc-handlers'
import type { ClaudeUsageStore } from '../claude-usage/store'
import type { CodexUsageStore } from '../codex-usage/store'
import type { OpenCodeUsageStore } from '../opencode-usage/store'
import type { RateLimitService } from '../rate-limits/service'
import type { CodexAccountService } from '../codex-accounts/service'
import type { ClaudeAccountService } from '../claude-accounts/service'
import type { AutomationService } from '../automations/service'
import type { AgentAwakeService } from '../agent-awake-service'
import type { CrashReportStore } from '../crash-reporting/crash-report-store'
import type { KeybindingService } from '../keybindings/keybinding-service'
import type {
  AiVaultPrepareSessionResumeArgs,
  AiVaultPrepareSessionResumeResult
} from '../../shared/ai-vault-resume-preparation'
import {
  getSavedRuntimeAiVaultHostInfos,
  prepareRuntimeAiVaultSessionResume,
  scanRuntimeAiVaultSessions
} from '../ai-vault/runtime-session-scanner'

let registered = false

type CoreHandlerLifecycleOptions = {
  onBeforeRelaunch?: () => void | Promise<void>
  onOrcaProfileAuthMutation?: () => void
  onBeforeOrcaProfileSignOut?: () => void
  getAdditionalAiVaultCodexHomePaths?: () => readonly string[]
  prepareAiVaultSessionResume?: (
    args: AiVaultPrepareSessionResumeArgs
  ) => Promise<AiVaultPrepareSessionResumeResult>
}

export function registerCoreHandlers(
  store: Store,
  runtime: OrcaRuntimeService,
  stats: StatsCollector,
  claudeUsage: ClaudeUsageStore,
  codexUsage: CodexUsageStore,
  openCodeUsage: OpenCodeUsageStore,
  codexAccounts: CodexAccountService,
  claudeAccounts: ClaudeAccountService,
  rateLimits: RateLimitService,
  mainWindowWebContentsId: number | null = null,
  automations?: AutomationService,
  commitMessageAgentEnv?: CommitMessageAgentEnvironmentResolvers,
  agentAwakeService?: AgentAwakeService,
  crashReports?: CrashReportStore,
  keybindings?: KeybindingService,
  lifecycleOptions: CoreHandlerLifecycleOptions = {}
): void {
  // Why: on macOS the app can stay alive after all windows close, then
  // openMainWindow() is called again on 'activate'. ipcMain.handle() throws
  // if a channel is registered twice, so we guard to register only once and
  // just update the per-window web-contents ID on subsequent calls.
  setTrustedBrowserRendererWebContentsId(mainWindowWebContentsId)
  setTrustedClipboardRendererWebContentsId(mainWindowWebContentsId)
  setTrustedUIRendererWebContentsId(mainWindowWebContentsId)
  setAgentBrowserBridgeRef(runtime.getAgentBrowserBridge())
  if (registered) {
    return
  }
  registered = true

  registerAppHandlers(store, { onBeforeRelaunch: lifecycleOptions.onBeforeRelaunch })
  registerCliHandlers()
  registerPreflightHandlers()
  registerClaudeUsageHandlers(claudeUsage)
  registerCodexUsageHandlers(codexUsage)
  registerOpenCodeUsageHandlers(openCodeUsage)
  registerCodexAccountHandlers(codexAccounts)
  registerAgentHookHandlers(runtime, { getPtyIdForPaneKey })
  registerCodexConfigSyncHandlers(codexAccounts.runtimeHomeService)
  registerAgentTrustHandlers()
  registerClaudeAccountHandlers(claudeAccounts)
  registerMiniMaxCredentialsHandlers(rateLimits)
  registerGrokAccountHandlers()
  registerRateLimitHandlers(rateLimits, codexAccounts)
  registerGitHubHandlers(store, stats)
  registerGitLabHandlers(store)
  registerHostedReviewHandlers(store, stats)
  registerLinearHandlers()
  registerJiraHandlers()
  registerActiveCollabHandlers(store)
  registerFeedbackHandlers()
  // Why here: agents read their skills directory at launch, so laying these down while the rest of
  // the IPC surface registers means the next agent a user starts already has them. Idempotent and
  // non-throwing, so a repeat launch is a no-op and a failure never blocks startup.
  installDefaultAgentSkillsOnStartup(store.getSettings().agentCapabilityBundledSkills)
  if (crashReports) {
    registerCrashReportingHandlers(crashReports)
  }
  registerExportHandlers()
  registerProjectPagesHandlers()
  registerProjectToolDataHandlers()
  registerLighthouseHandlers(store)
  registerStatsHandlers(stats)
  registerMemoryHandlers(store)
  registerNotificationHandlers(store, runtime)
  registerNotebookHandlers(store)
  registerOnboardingHandlers(store)
  registerWhatsNewHandlers()
  registerDashboardPopoutHandlers(store, keybindings)
  registerTerminalPreviewHandlers(runtime)
  registerDeveloperPermissionHandlers()
  // Why: diagnostics handlers are wired alongside telemetry but the two
  // lanes never share a code path — `ipc/diagnostics.ts` imports only from
  // `src/main/observability/`, never from `src/main/telemetry/`. Order is
  // not load-bearing; both register independent ipcMain channels.
  registerDiagnosticsHandlers()
  registerTerminalRenderDesyncEvidenceHandler()
  registerSettingsHandlers(store, agentAwakeService)
  registerSettingsTransferHandlers(store)
  registerSkillsHandlers(store)
  registerExtensionHandlers(store)
  // Why here, and only here: this is the one moment before any harness is spawned. Replacing a
  // binary or rewriting an MCP config underneath a running agent is the failure this pass must not
  // cause. Fire-and-forget so a slow package manager never delays a window appearing.
  void runExtensionAutoUpdates(store).catch((error: unknown) => {
    console.warn('[extensions] auto-update pass failed', error)
  })
  if (automations) {
    registerAutomationHandlers(store, automations)
  }
  if (keybindings) {
    registerKeybindingHandlers(keybindings)
  }
  registerTelemetryHandlers(store)
  registerOrcaProfileHandlers(store, {
    onBeforeRelaunch: lifecycleOptions.onBeforeRelaunch,
    onAuthMutation: lifecycleOptions.onOrcaProfileAuthMutation,
    onBeforeSignOut: lifecycleOptions.onBeforeOrcaProfileSignOut
  })
  // Why: the browser session registry configures partitions before any Store exists, so the
  // extension loader reads and writes settings through this bridge instead of importing one.
  registerBrowserExtensionSettingsBridge({
    getPaths: () => store.getSettings().browserExtensionPaths ?? [],
    setPaths: (paths) => {
      store.updateSettings({ browserExtensionPaths: paths })
    },
    listPartitions: () => browserSessionRegistry.listConfiguredPartitions()
  })
  registerWordPressLoginSettingsBridge({
    getUsername: () => store.getSettings().wordPressAutofillUsername ?? '',
    getAutoLogin: () => store.getSettings().wordPressAutofillAutoLogin === true,
    setConfig: ({ username, autoLogin }) => {
      store.updateSettings({
        wordPressAutofillUsername: username,
        wordPressAutofillAutoLogin: autoLogin
      })
    }
  })
  registerBrowserHandlers()
  registerShellHandlers(store)
  registerPetHandlers()
  registerSessionHandlers(store)
  registerUIHandlers(store)
  registerWorkspaceSpaceHandlers(store)
  registerSiteHandlers(store)
  registerCommitPipelinesHandlers(store)
  registerSiteRunHandlers(store)
  registerSiteImportLargeFileHandlers()
  registerSiteDbSnapshotHandlers(store)
  registerChatModeHandlers()
  registerChatConnectorHandlers()
  registerPlanAnnotationHandlers()
  registerSiteSetupApprovalHandlers(store)
  registerSiteSetupAgentHandlers()
  registerChatThreadStreamHandlers(store, commitMessageAgentEnv, (event, provenance) =>
    rateLimits.ingestLiveClaudeRateLimits(event, provenance)
  )
  registerBotsHandlers(commitMessageAgentEnv, store)
  registerChatEngineHandlers()
  registerChatThreadTitleHandlers({
    getSettings: () => store.getSettings(),
    getAgentEnvResolvers: () => commitMessageAgentEnv
  })
  registerSiteRootsHandlers(store)
  registerSiteStackHandlers(store)
  registerSiteToolHandlers(store)
  registerSiteBindHandlers(store)
  registerSiteCloneSourceHandlers(store)
  registerRepoHeadBranchHandlers()
  registerRemoteBranchesHandlers()
  registerSiteSetupHandlers(store)
  registerLocalWpCertHandlers(store)
  registerBitbucketAuthHandlers()
  registerSiteMcpHandlers(store)
  registerActiveCollabMcpHandlers()
  registerWorkspacePortHandlers(store)
  registerLocalhostWorktreeLabelHandlers(store)
  if (commitMessageAgentEnv) {
    registerFilesystemHandlers(store, commitMessageAgentEnv)
  } else {
    registerFilesystemHandlers(store)
  }
  registerFilesystemWatcherHandlers()
  registerRuntimeHandlers(runtime)
  registerRuntimeEnvironmentHandlers(store)
  registerEphemeralVmHandlers(store)
  registerAiVaultHandlers({
    getAdditionalCodexHomePaths: lifecycleOptions.getAdditionalAiVaultCodexHomePaths,
    prepareSessionResume: lifecycleOptions.prepareAiVaultSessionResume,
    getActiveRuntimeAiVaultHostInfos: () =>
      getSavedRuntimeAiVaultHostInfos(app.getPath('userData')),
    scanRuntimeAiVaultSessions: async (environmentId, args, options) =>
      scanRuntimeAiVaultSessions(app.getPath('userData'), environmentId, args, options),
    prepareRuntimeSessionResume: async (environmentId, args) =>
      prepareRuntimeAiVaultSessionResume(app.getPath('userData'), environmentId, args)
  })
  registerNativeChatHandlers()
  registerSubagentTranscriptHandler()
  registerClipboardHandlers(store)
  registerUpdaterHandlers(store)
  registerSpeechHandlers(store)
}
