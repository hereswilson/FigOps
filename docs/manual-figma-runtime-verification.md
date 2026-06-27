# Manual Figma Runtime Verification Checklist

Use this after `pnpm build` when validating the plugin inside Figma. Automated tests cover the manifest contract, module behavior, browser-rendered UI shell, and mocked bridge protocol; these checks cover the actual Figma runtime.

## Evidence Runs

### 2026-06-07 Figma Desktop Re-Import

- [x] Ran `pnpm build`.
- [x] Ran `pnpm figma:preflight`.
- [x] Imported `C:\Users\Wilson\Documents\FigOps\dist\manifest.json` through Figma Desktop `Plugins > Development > Import plugin from manifest...`.
- [x] Cleared the Figma console, closed the existing FigOps modal, and reopened `Plugins > Development > FigOps`.
- [x] Confirmed the stale `ENOENT` load error did not reappear.
- [x] Confirmed the plugin opened with `FigOps`, `Pending Sync 0`, `Handoff Home`, and workflow steps for `Overview`, `Connect`, `Link`, `Prepare`, `Map`, `Generate`, `Sync`, `Verify`, and `Status`.
- [x] Confirmed Connect, Link, Prepare, Map, Generate, Sync, Verify, and Status panels render in Figma Desktop.
- [x] Confirmed real selected-node codegen with a newly selected canvas frame.
- [x] Confirmed saved-settings reopen persistence through `figma.clientStorage`.
- [ ] Confirm credentialed provider checks against real customer/sandbox credentials.
- [ ] Confirm Figma Web published-plugin behavior.

Notes:

- The selected-node pass created a real Figma `Frame` in the open Desktop file, selected it, reopened FigOps, opened `Prepare`, and verified both `Analyze selection` and `Generate` produced a snippet from the selected frame.
- The first selected-node pass exposed a real Desktop runtime bug: Figma rejected synchronous `figma.getNodeById` under `documentAccess: "dynamic-page"`. The adapter now uses `figma.getNodeByIdAsync` when available.
- The saved-settings pass used fake non-secret Azure DevOps values: organization `figops-test-org`, project `figops-test-project`, and a fake PAT. After close/reopen, the fake organization and project rehydrated from Figma `clientStorage`.

### 2026-06-09 Figma Desktop Version Check

- [x] Ran `pnpm figma:desktop:version`.
- [x] Recorded installed Figma Desktop version `126.5.5`.
- [x] Recorded that version `126.5.6` exists but is not offered at the current rollout stage.

Notes:

- This is environment evidence only; it does not mark post-cleanup Figma Desktop import as passed.
- Command output reported installed version `126.5.5`, lastKnownVersion `126.5.5`, winget package version `126.5.6`, MSI feed version `126.4.13`, and update status "a newer candidate exists, but it is not offered at this rollout stage."

### 2026-06-09 Browser UI Smoke After Zero-State Sync Cleanup

- [x] Ran focused UI tests for workflow shell, workflow-map alignment, and stable workflow controls.
- [x] Opened `http://127.0.0.1:5173/src/app/ui.html` in the in-app browser.
- [x] Confirmed the top chrome does not show a `Pending Sync 0` button when the queue is empty.
- [x] Confirmed the home panel still shows `0 pending sync items` as local status context.
- [x] Confirmed workflow Back and Workflow controls remain fixed at 92px when switching from Overview to Prepare.
- [x] Confirmed compact width has no horizontal overflow and expands workflow controls consistently to one column.
- [ ] Re-run Figma Desktop import after the zero-state sync cleanup.
- [ ] Re-run Figma Web or published-plugin verification after the zero-state sync cleanup.

Notes:

- This is browser-rendered UI evidence, not Figma Desktop import evidence. It validates the React UI surface after the zero-state sync cleanup, while real Desktop/Web runtime verification remains pending.

### 2026-06-09 Figma Desktop Workflow Chrome Rerun

- [x] Ran `pnpm build`.
- [x] Ran `pnpm test:runtime`.
- [x] Ran `pnpm figma:preflight`.
- [x] Ran `pnpm release:evidence:artifacts`.
- [x] Opened the current FigOps development plugin in Figma Desktop `126.5.5`.
- [x] Confirmed `STEP 1 OF 9`, `Overview`, `Workflow`, `Suggested action`, and `Handoff Home` rendered.
- [x] Confirmed the top chrome does not show a `Pending Sync 0` button when the sync queue is empty.
- [x] Confirmed the home panel still shows `0 pending sync items` as local status context.
- [x] Expanded `How this step works` and confirmed it explains how the user got here and what the screen does.
- [ ] Confirm Figma Web or published-plugin behavior after the zero-state sync cleanup.

Notes:

- This evidence is scoped to rendered workflow chrome in Figma Desktop after the zero-state sync cleanup. It does not prove Figma Web/published behavior, Dev Mode codegen, plugin-data/relaunch, or credentialed provider checks.
- The observed plugin modal exposed `Frame 1`, `Frame selected`, `Connection Ready to check`, `Task link Not linked`, `Next action`, and `Link selected frame`, which confirms the current-file context remained visible while the empty pending-sync top control stayed hidden.
- The Figma/devtools console still showed environment/runtime noise, including the `local-network-access` warning and a superseded-run warning expected during local development. This evidence does not claim a clean-console runtime run.

### 2026-06-09 Figma Desktop Current Package Runtime Rerun

- [x] Opened the current FigOps development plugin from `Plugins > Development > FigOps` in Figma Desktop `126.5.5`.
- [x] Confirmed the reopened plugin rendered `FigOps`, `STEP 2 OF 9`, `Connect`, `Settings`, and `Setup wizard`.
- [x] Confirmed saved setup state survived plugin close/reopen with `Choose providers complete` and `Add credentials complete`.
- [x] Confirmed the reopened settings panel still showed `Credentials are stored in Figma clientStorage on this device`.
- [x] Navigated to `Prepare` and confirmed `STEP 4 OF 9`, `Code Generation`, `Generate`, `Analyze selection`, and `Copy` rendered.
- [x] Confirmed `Analyze selection` produced a selected-frame snippet containing `data-figops-constraints` and `data-figops-resizing`.
- [x] Confirmed `Analyze selection` produced `Handoff summary`, `62% ready`, `4 readiness gaps`, `0 token references`, `0 mismatches`, `4 package files`, and `Selection analyzed.`.
- [x] Confirmed `Generate` preserved the selected-frame snippet and reported `Snippet generated.`.
- [ ] Confirm Figma Web or published-plugin behavior.
- [ ] Confirm real Dev Mode codegen behavior.
- [ ] Confirm plugin-data/relaunch behavior.
- [ ] Confirm credentialed provider checks against real customer/sandbox credentials.

Notes:

- This evidence refreshes the Desktop local-development scope for current-package plugin launch, selected-frame codegen, and `figma.clientStorage` reopen persistence.
- This evidence does not prove Web/published behavior, real Dev Mode codegen, plugin-data/relaunch behavior, credentialed provider behavior, or clean-console behavior.
- The Figma/devtools console still showed environment/runtime noise, including Figma multiplayer/livegraph messages and provider-related 403 noise, so this evidence does not claim a clean-console runtime run.

## Automated Preflight

- [ ] Run `pnpm build`.
- [ ] Run `pnpm figma:preflight`.
- [ ] Run `pnpm test:runtime`.
- [ ] Run `pnpm test:e2e`.
- [ ] Confirm the preflight uses `dist/manifest.json`, `dist/plugin.js`, and `dist/ui.html`.
- [ ] Confirm the packaged `ui.html` does not reference the Vite dev server or source entrypoints.

## Import and Boot

- [ ] Record the Figma Desktop version, operating system, date, and tester.
- [ ] Import `dist/manifest.json` through Figma Desktop plugin development.
- [ ] Confirm the plugin opens without console errors.
- [ ] Confirm `Start handoff` renders.
- [ ] Confirm workflow steps render for `Overview`, `Connect`, `Link`, `Prepare`, `Map`, `Generate`, `Sync`, `Verify`, and `Status`.
- [ ] Confirm `Handoff path` exposes the workflow path without release evidence copy.
- [ ] Confirm each workflow stage has one contextual primary action.
- [ ] Confirm the top chrome does not show a `Pending Sync 0` button when the sync queue is empty.
- [ ] Close and reopen the plugin, then confirm saved settings load from `figma.clientStorage`.

## Canvas and Dev Mode

- [ ] Open `Prepare` and confirm task linking can read the selected frame.
- [ ] Open `Generate` and confirm generated snippets use the Design AST.
- [ ] Confirm Dev Mode codegen renders Razor and TSX snippets.
- [ ] Open `Sync` and confirm grouped differences can be reviewed and persisted.
- [ ] Open `Verify` and confirm a QA decision can be recorded.

## Plugin Data And Relaunch

- [ ] Link a selected real frame to a provider-backed or sandbox tracked item.
- [ ] Confirm node plugin data can be read back through the plugin as the linked task.
- [ ] Confirm the linked node exposes the `Sync FigOps` relaunch button.
- [ ] Close and reopen the plugin, then confirm the linked task is still detected from node plugin data.
- [ ] Run the `Sync FigOps` relaunch command and confirm the UI receives the relaunch event.
- [ ] Record the provider mode, task id/key, node id, and evidence artifact without secrets.

## External Integrations

- [ ] Validate an Azure DevOps cloud PAT with least-privilege scopes.
- [ ] Validate an Azure DevOps Server URL, collection, project, and PAT when available.
- [ ] Validate a Jira Cloud or Data Center credential profile when available.
- [ ] Validate a GitHub source-control profile with `owner/repo` and confirm PR, commit, and branch metadata loads.
- [ ] Validate a GitHub Enterprise Server source-control profile with `/api/v3` base URL and confirm branch links open on the enterprise host.
- [ ] Validate a GitLab source-control profile with project path or ID and confirm merge request, commit, and branch metadata loads.
- [ ] For self-managed GitHub/GitLab hosts, confirm the deployed manifest includes the enterprise host in `networkAccess.allowedDomains`.
- [ ] Confirm unsupported providers fail with a clear "not implemented yet" message.
- [ ] Load a localhost staging URL in Visual QA and confirm the iframe CSP guidance is shown if embedding is refused.
