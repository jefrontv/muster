# Lock a site environment after a rejected SSH login

## Problem

Server passwords have changed and many Muster environments still hold the old ones. An agent calls `run_ssh_command`, `test_connection`, a WP-CLI tool or a deploy, the login fails, and the agent tries again. Each failed login counts toward the server firewall's limit (cPanel LFD/CSF, fail2ban), and after a handful the user's IP gets blocked.

## Goal

After one rejected SSH login, Muster puts that environment in a **Locked** state. While locked, nothing in Muster opens an SSH connection to it: no agent tool, no run, no health check, no `confirm=true` override. The lock lifts when the user corrects the connection details or unlocks it by hand.

## How it works today (verified in code)

- Every site SSH connection goes through `createSiteSshSession` (`src/main/sites/site-ssh-session.ts:41`). Callers: import and deploy pipelines, `withRemoteSiteTool`, `site-wp-cli-exec.ts`, `site-tools-diagnostics.ts` (test connection / health), and the MCP engine's `openSshSession` (`run_ssh_command`, transfer tools, WP target tools).
- `SshConnection.connect()` already stops on an auth error instead of retrying (`src/main/ssh/ssh-connection.ts`, `isAuthError`), and site sessions pass no credential prompt. So one call is one failed login. The repeats come from callers calling again.
- The MCP server is a second Electron process that reads `orca-data.json` from disk (`site-mcp-store-refresh.ts`). Any lock state must live on disk where both processes can read it, and must not ride inside the `Site` record, because the GUI saves that record whole and would overwrite a lock written by the MCP process.

## Design

### 1. Lock store (main, shared by both processes)

New file `src/main/sites/site-environment-lock-store.ts`, backed by `<userData>/site-environment-locks.json` (next to `site-secrets/`). Atomic write (temp file + rename). Read from disk on every check, so a lock set by the MCP process blocks the GUI process at once and the other way round.

```ts
// src/shared/site-types.ts
export type SiteEnvironmentLockReason = 'auth-rejected' | 'unreachable'

export type SiteEnvironmentLock = {
  siteId: string
  environment: string
  reason: SiteEnvironmentLockReason
  lockedAt: number
  /** user@host:port the rejected login used */
  target: string
  /** Redacted ssh2 message, e.g. "All configured authentication methods failed" */
  detail: string
  /** What made the attempt: 'agent:run_ssh_command', 'deploy', 'import', 'test-connection', ... */
  source: string
  /** Fingerprint of the connection details at lock time; a different fingerprint means the details were corrected */
  credentialFingerprint: string
}
```

Functions: `getEnvironmentLock(siteId, env)`, `lockEnvironment(lock)`, `unlockEnvironment(siteId, env)`, `listEnvironmentLocks()`, `deleteLocksForSite / renameEnvironmentLock` (kept in step with secret copy/delete for renamed or removed environments).

### 2. Credential fingerprint (auto-unlock on corrected details)

`credentialFingerprint` = sha256 of hostname, port, username, `sshUseAgent`, and the sha256 of the stored encrypted SSH secret file bytes (ciphertext only; the password is never hashed or written in plain form).

`getEnvironmentLock` compares the stored fingerprint with the current one. If they differ, the user changed the host, port, user, key option or password since the lock, so the lock is removed and the call proceeds. This covers edits made in the Sites page, by an ocsites import, or by a secret set from anywhere, without wiring a "clear lock" call into each edit path. The `sites:setSecret` and environment patch IPC handlers also clear the lock directly so the UI updates on the same tick.

### 3. The chokepoint

In `createSiteSshSession`:

1. Before connecting, call `assertEnvironmentUnlocked(config)`. A live lock throws `SiteEnvironmentLockedError` (subclass of `SiteRunStepError`, step `ssh-connect`) and no socket is opened.
2. On a connect failure where `isAuthError(error)` is true, write the lock, then rethrow as `SiteEnvironmentLockedError` with the original detail.

`SiteRunConfig` gains a `source` string so the lock records what made the attempt.

Network failures (timeout, refused, reset, host unreachable) lock the environment on the first one, with reason `unreachable` ("Server unreachable, your IP may be blocked"). DNS failures and a local network outage (ENETUNREACH) do not lock. The fingerprint does not clear an `unreachable` lock (the details may be right and the IP banned), so only a manual unlock lifts it.

### 4. Refuse before connecting (plans and agent tools)

- `SiteRunBlockedReason` gains `'environment-locked'`. `buildSiteRunPlan` / `buildSiteToolPlan` add it when a live lock exists. It is not `confirmable`, so `confirm=true` and `env=` cannot override it.
- `run_ssh_command`, the transfer tools, WP-CLI/WP target tools, `test_connection`, `check_health`, `run_import_functions` and `run_deploy_functions` return a structured refusal instead of attempting:

```json
{
  "ok": false,
  "blocked": true,
  "locked": true,
  "blocked_by": ["environment-locked"],
  "environment": "production",
  "target": "deploy@dedicated-11.example.com:22",
  "locked_at": "2026-12-14T03:20:11Z",
  "message": "SSH for 'production' is locked: the server rejected the stored login. Do not retry this or any other SSH route (raw ssh, sshpass, scp, another tool). Repeated failures get the user's IP blocked. Ask the user to update the SSH details or unlock it in Muster > Sites."
}
```

- The `muster-sites` server instructions gain one line: a `locked` result is final until the user acts; never retry it and never fall back to raw `ssh`.
- MCP environment-edit tools refuse changes to `hostname`, `sshPort`, `username` and `sshUseAgent` on a locked environment, so an agent cannot "unlock" by changing a field. There is no MCP unlock tool. Agents already cannot set passwords.

### 5. GUI notification

- Main watches `site-environment-locks.json` (`fs.watch`, debounced). When a new lock appears (from either process) it sends `sites:changed` for that site and a new `sites:environmentLocked` event with the lock.
- `SiteSummary` gains `locks: Record<string, SiteEnvironmentLock>` (live locks only), filled in `site-summary.ts`.
- New IPC `sites:unlockEnvironment` ({siteId, environment}) returns `SiteResult<null>`.

### 6. UI

Colors come from the `--status-*` danger/attention tokens in `main.css`; no raw palette classes (`check:raw-status-palette`).

1. **Dedicated toast** (`site-environment-lock-toast.tsx`, `toast.custom` like `plan-review-toasts.ts`). Lock icon, title "SSH locked: <site> · <env>", one line "The server rejected the login for deploy@host. Muster stopped further attempts so the server doesn't block your IP.", buttons **Fix details** (opens Sites on that site and environment, focuses the SSH password field) and **Unlock**. Stays until dismissed. One toast per lock, deduped by site+env+lockedAt.
2. **Environment locked banner** at the top of `SiteEnvironmentSection`: lock icon, "Locked after a rejected SSH login", the target, relative time, source ("by an agent via run_ssh_command"), the redacted error, a hint "Saving a new password, user, host, port or key option unlocks it", and an **Unlock anyway** button.
3. **Credential fields flagged**: host, port, user, password and the key checkbox get the danger ring while locked.
4. **Run buttons disabled** for that environment with an inline reason ("Locked: fix SSH details or unlock"), not a tooltip (STYLEGUIDE: blocking warnings go inline).
5. **Badges**: lock icon on the environment tab/selector and on the site's row in the Sites list (`SiteRow.tsx`), so a locked site is visible without opening it.
6. **Unlock confirm**: a small popover, "Unlock without changing details? If the password is still wrong, the next attempt fails and locks it again." Buttons Cancel / Unlock. After unlocking, a plain success toast.

All strings go through `translate()` with entries in en, es, ja, ko and zh.

## Files

- New: `src/main/sites/site-environment-lock-store.ts` (+ test), `src/main/sites/site-environment-lock-fingerprint.ts` (+ test), `src/main/sites/site-environment-lock-watcher.ts`, `src/renderer/src/components/sites/SiteEnvironmentLockBanner.tsx`, `src/renderer/src/components/sites/site-environment-lock-toast.tsx`, `src/renderer/src/components/sites/use-environment-lock-toast.ts`.
- Changed: `site-ssh-session.ts`, `pipeline-contract.ts` (error + `source`), `site-run-config.ts`, `site-run-plan.ts`, `src/shared/site-run-types.ts`, `src/shared/site-types.ts`, `site-summary.ts`, `site-connection-health.ts` (report `locked` as its own failure), `site-secret-store.ts` callers for rename/delete, MCP tools listed in section 4, `site-mcp-env-tools.ts`, MCP server instructions, `src/main/ipc/sites.ts`, preload, `store/slices/sites.ts`, `SiteEnvironmentSection.tsx`, `SiteDetailPanel.tsx`, `SiteRow.tsx`, five locale files.
- The working tree already has uncommitted edits in `site-secret-store.ts`, `sites-result.ts`, `SitesPage.tsx`, `store/slices/sites.ts`, `site-types.ts` and the locales. This work builds on top of them and does not revert them.

## Tests

- Lock store: concurrent writers, corrupt file treated as empty, fingerprint change clears the lock, rename/delete follow the environment.
- `createSiteSshSession`: auth failure writes a lock and throws the locked error; a locked environment throws without constructing `SshConnection`; a timeout does not lock.
- Run/tool plans: `environment-locked` blocks and is not confirmable; `confirm=true` and `env=` do not bypass.
- MCP: `run_ssh_command` on a locked env returns the refusal and opens no session (fake context counts `openSshSession` calls: 0); env-edit tools refuse connection-field changes on a locked env.
- Renderer: banner renders from `summary.locks`, Unlock calls IPC, run buttons disabled, toast fires once per lock.

## Verification and screenshots

1. `pnpm typecheck` (with `--force` / clean tsbuildinfo, since incremental runs have reported stale clean results), `pnpm lint`, `pnpm test` for the touched suites.
2. Run the app in dev, point a test environment at a host with a deliberately wrong password, and trigger `run_ssh_command` once.
3. Capture screenshots of each state and publish them in one artifact:
   - Environment unlocked (before)
   - Toast on lock
   - Environment section locked (banner, flagged fields, disabled run buttons)
   - Sites list row with lock badge
   - Unlock confirm popover
   - Unlocked after fixing the password (lock gone automatically)
   - The agent's refusal JSON from a second `run_ssh_command` call

## Out of scope

- Raw `ssh` that an agent runs from its own shell. Muster never hands out passwords, so it cannot intercept that path; the refusal message and server instructions tell agents not to try it.
- Changing ssh2's auth method order (it can offer `none` before `password`, which some firewalls count). Worth a follow-up if a single attempt still trips a ban.

## Decisions from review

1. Network failures lock too, on the first failed connect (changed from 3-in-15-minutes after review).
2. Unlock keeps the confirm popover.
