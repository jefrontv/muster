# Site setup: add the project to the sidebar during setup

## Problem

The guided setup (`muster://configure` links, New site, Finish setup) only offers **Open project** on the "ready" screen, and only when the run knows the checkout path. Two cases leave users with no way in:

1. **A step fails (usually Import).** The failed screen has only "Finish later" and "Change and retry". The clone already registered the project in main, but the sidebar never refetches, so it isn't visible either.
2. **Retrying through Finish setup.** That path starts the run with `kind: 'site'`, and the runner sets `path: ''` for it. When the retry succeeds, the ready screen has no path, so the Open project button never renders.

## Change

1. **Add the project in the background as soon as the run has a path.** A new hook, `use-site-setup-project-sync.ts`, watches `snapshot.path`. The first time it is set (after Clone, after Register for an existing folder, or at start for Finish setup) it:
   - refetches repos, so a project the clone registered in main shows up in the sidebar;
   - if the path still isn't a project, adds it quietly through `window.api.repos.add` (git first, folder fallback, no non-git confirm dialog and no "Project added" toast), then refetches;
   - never switches the active project. The user stays in the dialog.
   This runs whatever happens next, so a failed Import still leaves the project in the sidebar.
2. **Give Finish setup a path.** The runner seeds `path` from the site record when the source is `kind: 'site'`, so the ready screen shows Open project on a retry.
3. **Show Open project on the failed screen.** `SiteSetupRun` gets an optional `onOpenProject`. When the path is known, the failed footer reads: Finish later · Open project · Change and retry. Open project closes the dialog and selects the project that's already in the sidebar (same `openSiteProject` call the ready screen uses, which now only activates).
4. **Open project on the ready screen** keeps working the same way, but it no longer has to add the repo because the sync already did.

## Out of scope

- No change to which steps run, retry logic, or the minimised status-bar chip.
- A failed Clone has no folder, so there is still nothing to open in that case.

## Tests

- `use-site-setup-project-sync`: refetches once per path; adds quietly when missing; does nothing for an empty path; never activates.
- `site-setup-runner.test.ts`: `kind: 'site'` start seeds `path` from the site.
- `SiteSetupRun.test.tsx`: failed footer shows Open project only when `onOpenProject` is set.
- Run the app: fail an Import on a `muster://configure` link, check the project is in the sidebar, click Open project, land in it.
