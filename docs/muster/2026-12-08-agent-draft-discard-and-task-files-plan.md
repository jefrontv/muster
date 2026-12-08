# Agents and bots: discard drafts, manage task draft files

## Problem

Agents and bots can queue, list and amend comment drafts and task drafts, but they can't remove one. When a draft is wrong or no longer needed, the agent has to ask the person to discard it by hand.

Files on task drafts work differently by caller:

- Coding agents (muster-sites MCP) can pass `attachments` on `queue_task_draft` and `amend_task_draft`, but the tool descriptions don't say how to remove files, and the list output only gives file names.
- Bots can't attach files to task drafts at all. The bot tool schema has no `attachments` field, and Muster's task draft store refuses bot files (`task-draft-store.ts`, "Bots cannot attach files to task drafts yet").

## Where things live

| Draft | Coding agents (muster-ui) | Bots (muster-bots) |
| --- | --- | --- |
| Comment drafts | `agent-comment-draft-store.ts`, tools in `site-mcp-comment-draft-tools.ts` | the bots server's own `CommentDraftStore` (`server/muster-comment-drafts.ts`), tools in `server/drivers/agents-muster-comment-drafts-tools.ts` |
| Task drafts | `task-draft-store.ts`, tools in `site-mcp-task-draft-tools.ts` | same Muster store; bot tools forward through Muster's site write bridge (`server/routes/muster-task-drafts.ts`) |

## Changes

### 1. Discard a comment draft

New tool `discard_comment_draft` with `draft` (id or waiting number) and an optional `reason`.

- muster-ui: new `discard` op in `comment-draft-tool-ops.ts`, calling the store's existing `setStatus(id, 'discarded')`, which already deletes the draft's files. If the draft is in the release queue, the queue entry is cancelled first, so it doesn't fire later as "Not sent: already posted or discarded".
- muster-bots: new `discard` internal route calling `CommentDraftStore.setStatus`. Same ownership rule as amend: a bot discards only drafts it queued.
- A bot discarding a draft that Muster has queued for release: Muster drops queue entries whose bot draft is no longer waiting when the Bots server reports a change, so nothing posts and no "Not sent" toast appears.
- Agents can discard a draft the person edited or queued. The reply says so ("the person had edited it" / "it was queued to post at ..."), so the agent can tell the person.

### 2. Discard a task draft

New tool `discard_task_draft` with `draft` (id or waiting number) and an optional `reason`.

- muster-ui: new `discard_task` op in `task-draft-tool-ops.ts`, calling the existing `store.discard`. Bots only see and discard their own drafts (the existing `visibleTo` rule). A queued release entry is cancelled first.
- muster-bots: new `discard_task_draft` tool, forwarded over the bridge as `discard_task`.

### 3. Files on task drafts

- Bots get `attachments` on `queue_task_draft` and `amend_task_draft`, with the same meaning as comment drafts: the list replaces the bot's own files, keeps the person's, `[]` removes the bot's, and leaving it out keeps everything.
- The bridge gets the bot's allowed folders: the bots server sends `roots` (the same folders bots use for comment draft files: workspace, data export folders, the thread's folder) in `source.bot`. Muster checks bot paths against those roots plus Downloads, and drops the "Bots cannot attach files" refusal.
- Both sides: the tool descriptions say how to remove files (`attachments: []`). List output marks each file as the agent's or the person's, so the agent knows what it can replace.

### 4. Supporting changes

- muster-bots: register the new tool names in `agents-catalog-goldens/profiles.json`, keep them off the read-only list (they change state), and update `CHANGES.md`.
- Tests:
  - muster-ui: `agent-comment-draft-store.test.ts` / `task-draft-tool-ops.test.ts` cover discard, queue cancel, bot discard refused for another bot's draft, and bot files inside and outside roots.
  - muster-bots: `muster-comment-drafts.test.ts` covers internal discard and ownership; `muster-task-drafts.test.ts` covers forwarding `discard_task` and `roots`; the tool tests check the new schemas.

## Release order

1. muster-bots: commit, push `muster`, tag `v0.1.133-muster.29`. The artifact workflow publishes the tarball.
2. muster-ui: update `config/muster-bots.json` (version and sha256 from the published artifact), commit with the Muster changes, bump to 1.19.3, push `muster`, then write release notes once it publishes.
3. Merge into `main` and check out the target branch afterwards, per the standing preference.

Order matters. An older Muster refuses the new bridge ops with "this build cannot ..." errors, and an older Bots server simply lacks the new tools, so either half shipping alone fails safely.

## Out of scope

- Restoring a discarded draft. Discarded drafts still show with `status: all`, and the agent can queue a new one.
- Letting agents remove the person's own files. Agents only replace their own; the person removes theirs in Muster.

## Estimate

About 2 to 3 hours for code and tests across both repos, plus about 20 minutes for the bots artifact build and 25 minutes for the Muster release.
