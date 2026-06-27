# Figma Plugin Runtime Investigation

Date: 2026-06-05

Environment:

- App: Figma Desktop 126.5.5 on Windows.
- Plugin: local FigOps development plugin imported from `dist/manifest.json`.
- Relevant generated artifacts:
  - `test-results/figma-es-matrix/results.json`
  - `test-results/figma-es-matrix/builtins-results.json`
  - `test-results/figma-webpack-assets/9529-8d697b2c12435105.min.js`
  - `test-results/figma-webpack-assets/figma_app-248b4828e332a6f0.min.js`
  - `test-results/figma-app-asar/`

## Question

Figma's plugin docs say the main-thread sandbox supports ES2020+ syntax and the bundling docs recommend `target: "es2020"`, but local Desktop plugin runs rejected object spread, optional chaining, nullish coalescing, BigInt literals, and other modern syntax. We needed to determine whether this was a FigOps build issue, a minification issue, or a Figma loader/runtime mismatch.

## Official Docs Baseline

- Figma's "How Plugins Run" page says plugin main-thread code runs in a sandbox with "modern JavaScript (ES2020 and beyond)", including optional chaining, nullish coalescing, logical assignment, BigInt, private fields, static blocks, async generators, `structuredClone`, and RegExp `v` flag.
- Figma's "Libraries and Bundling" page recommends TypeScript `target: "es2020"` and says that setting emits syntax the plugin sandbox natively supports.
- Figma's manifest docs say local/development servers should use `networkAccess.devAllowedDomains`, while release-facing domains belong in `allowedDomains`.

## Observed Syntax Boundary

Minimal plugin probes were loaded through Figma Desktop's real `Plugins > Development > FigOps` path.

Passed:

- ES5 baseline
- `const` / `let`, arrows, template literals
- class methods
- destructuring
- array spread
- function rest parameters
- `async` / `await`

Rejected before the plugin UI loaded:

- object spread: `Unexpected token ...`
- object rest: `Unexpected token ...`
- optional catch binding: `Unexpected token {`
- optional chaining: `Unexpected token .`
- nullish coalescing: `Unexpected token ?`
- logical assignment: `Unexpected token ?`
- BigInt literal: `Unexpected token ILLEGAL`
- private class field: `Unexpected token ILLEGAL`
- class static block: `Unexpected token ;`
- numeric separator: `Unexpected token ILLEGAL`
- async generator: `Unexpected token *`

The practical parser boundary is therefore approximately ES2017, not ES2020+.

## Runtime Built-ins

Separate probes used ES2017-compatible syntax to test runtime globals and constructors.

Passed:

- `BigInt("1")`
- `Promise.allSettled`
- `Promise.any`
- `Promise.withResolvers`
- `WeakRef`
- `FinalizationRegistry`
- `Array.prototype.at`
- `Object.hasOwn`
- RegExp named groups via constructor
- RegExp dotAll via constructor

Failed at runtime:

- `structuredClone` was missing.
- RegExp `v` flag failed with invalid flags.

This proves the issue is not simply "the JS runtime is old." It is a split: some modern runtime features exist, but the plugin launch path still performs an older syntax parse before the runtime executes the code.

## Loader Evidence

The syntax-error stack traces pointed to Figma web assets:

- `9529-8d697b2c12435105.min.js.br`
- `figma_app-248b4828e332a6f0.min.js.br`

After downloading and decompressing those assets, the relevant path was:

1. The local plugin runner receives plugin source and a `checkSyntax` flag.
2. Unless Figma's `plugins_remove_syntax_checking` feature flag disables the step, it calls an internal syntax check before running the VM.
3. That syntax checker downloads `scripts/esprima-4.0.1.min.js`.
4. It runs `esprima.parse(...)` in a worker.
5. If parsing fails, Figma throws `Syntax error on line ...` and the VM never receives the plugin code.
6. If parsing succeeds, Figma calls the actual VM runner with `checkSyntax: false`.

That explains why switching Figma's "Use developer VM" setting did not change the result: the rejection happens before the selected VM runs.

Esprima 4.0.1's own package metadata says it has full ECMAScript 2017 support. A direct local parser check matched Figma's behavior:

- ES2017 async function: pass
- object spread: fail
- optional chaining: fail
- nullish coalescing: fail
- BigInt literal: fail

## Why The Docs Conflict With Reality

The docs appear to describe the intended/current plugin sandbox capabilities. The local Desktop launch path still includes an older web-app syntax preflight based on Esprima 4.0.1. That preflight can reject ES2018+ and ES2020+ syntax before the documented sandbox gets a chance to run it.

In short:

- Docs say the sandbox can handle ES2020+.
- The Desktop loader still gates local plugin code with an ES2017-era parser.
- The loader wins because it runs first.

## Minification And Target

Minification itself is not the root cause. The failure appears when the final `dist/plugin.js` contains syntax Esprima 4.0.1 cannot parse.

The safe configuration is:

- Keep `FIGMA_PLUGIN_TARGET` defaulting to `es2017`.
- Keep esbuild minification enabled against that target.
- Keep `figma:preflight` to reject unsupported syntax in the emitted plugin main bundle.

Disabling minification was a temporary diagnostic workaround. With target `es2017`, minification can stay on.

## Local Network Access Warning

The warning `Unrecognized feature: 'local-network-access'.` still appears after moving localhost entries to `networkAccess.devAllowedDomains`.

That is expected from the evidence:

- The warning appeared in ES5 baseline probes, so it is not caused by FigOps plugin code or modern syntax.
- The string `local-network-access` appears in Figma's own downloaded app bundle.
- The bundle conditionally sets iframe permissions such as `local-network-access *` for plugin network frames.

The warning is therefore Figma Desktop / Chromium iframe-permission noise, not a FigOps manifest error. Moving localhost entries to `devAllowedDomains` was still correct because the manifest docs recommend that separation.

## Historical Desktop Runtime State

The repo has been restored to a normal FigOps package manifest after the Figma Desktop asar extraction briefly overwrote root package metadata. The Desktop extraction evidence remains under `test-results/figma-app-asar/`; the accidental root copies were removed.

Verified after restoration:

- `pnpm install`
- `pnpm build`
- `pnpm figma:preflight`
- `pnpm test:runtime`
- Figma Desktop smoke: FigOps opens, shows `Pending Sync 0`, and the primary action is `Next: Connect`.

The only fresh Figma console warning is `Unrecognized feature: 'local-network-access'.`

This section is historical evidence from the 2026-06-05 Desktop runtime investigation. The 2026-06-09 browser UI smoke after zero-state sync cleanup confirms the current UI no longer shows a top-chrome `Pending Sync 0` button when the queue is empty, while the home panel still reports `0 pending sync items`. Figma Desktop/Web import must be rerun before claiming the updated sync chrome is verified inside Figma.

## 2026-06-07 Re-Import Evidence

The current generated plugin was reloaded through the real Figma Desktop development import flow after an older stale launch showed `ENOENT` for `dist/manifest.json`.

Verified before import:

- `pnpm build`
- `pnpm figma:preflight`
- `dist/manifest.json` exists at `C:\Users\Wilson\Documents\FigOps\dist\manifest.json`
- Manifest points to packaged files: `plugin.js` and `ui.html`

Manual Figma Desktop steps completed:

1. Opened Figma Desktop 126.5.5.
2. Imported `C:\Users\Wilson\Documents\FigOps\dist\manifest.json` through `Plugins > Development > Import plugin from manifest...`.
3. Cleared the Figma console.
4. Closed the existing FigOps plugin modal.
5. Reopened the freshly imported development plugin through `Plugins > Development > FigOps`.

Fresh launch evidence:

- Dialog title: `FigOps`
- Workflow steps rendered: `Overview`, `Connect`, `Link`, `Prepare`, `Map`, `Generate`, `Sync`, `Verify`, `Status`
- Overview rendered `Handoff Home`, `Pending Sync 0`, `No frame selected`, and `Next: Connect`
- Connect rendered the Settings setup wizard, provider selectors, `Save`, `Run diagnostics`, and `Clear stored credentials`
- Link rendered the Task Management panel
- Prepare rendered the Code Generation panel
- Map rendered the Build Component Map panel
- Generate rendered the Code Generation panel
- Sync rendered the Pending Sync panel
- Verify rendered staging URL, ghost opacity, baseline, and visual feedback controls
- Status rendered task, source-control, and handoff status context

Fresh console result:

- The stale `ENOENT` load error did not reappear after re-import, console clear, close, and reopen.
- The only observed console warning was `Unrecognized feature: 'local-network-access'`, matching the known Figma Desktop iframe-permission warning above.

Not verified in this pass:

- Credentialed provider diagnostics against real customer/sandbox credentials.
- Figma Web published-plugin behavior.

## 2026-06-07 Selected Frame And ClientStorage Evidence

The current Desktop build was verified against real Figma canvas state, not only mocked runtime fixtures.

Manual Figma Desktop steps completed:

1. Closed the FigOps modal.
2. Created and selected a real Figma `Frame` in the open Desktop file.
3. Reopened FigOps through `Plugins > Development > FigOps`.
4. Opened `Prepare`.
5. Ran `Analyze selection` and `Generate`.
6. Saved fake non-secret Azure DevOps settings.
7. Closed and reopened FigOps.
8. Confirmed the fake organization and project values rehydrated from Figma `clientStorage`.

Selected-node result:

- Figma Desktop reported `1 item selected`.
- The Code Generation panel rendered without the recoverable UI error after the fix.
- `Analyze selection` produced a snippet from the selected frame:
  `<div data-figops-constraints="horizontal:min;vertical:min" data-figops-resizing="horizontal:fixed;vertical:fixed;grow:0;align:inherit;positioning:auto"></div>`
- The handoff preparation panel rendered `Selection analyzed.` with a readiness summary.
- `Generate` preserved the generated selected-frame snippet.

Runtime bug found and fixed:

- The first selected-frame run hit Figma's dynamic-page runtime guard: `getNodeById` cannot be used with `documentAccess: "dynamic-page"`.
- `FigmaCanvasLinkRepository` now resolves nodes with `figma.getNodeByIdAsync` when available and keeps the synchronous fallback only for older/mocked runtimes.
- Focused regression evidence: `tests/task-management/task-management-figma-canvas.test.ts` covers the dynamic-page error shape and verifies the async lookup path.

Saved-settings result:

- The pass used fake non-secret values only: organization `figops-test-org`, project `figops-test-project`, and a fake PAT.
- After close/reopen, `figops-test-org` and `figops-test-project` were visible in the Settings credential fields.
- This verifies the plugin-facing save/load path through Figma `clientStorage`; it does not validate real provider credentials.

## Recommendation

Keep the plugin main bundle on `es2017` until Figma either removes that syntax precheck or updates it to a parser that matches the documented ES2020+ sandbox. Keep minification enabled.

FigOps now uses Esprima 4.0.1 in `figma:preflight` so the local build gate matches Figma Desktop's current loader more closely than regex syntax checks did. That does not fix Figma Desktop itself, but it turns the upstream mismatch into a deterministic local build failure instead of a late manual-import surprise.

Run `pnpm figma:desktop:version` after Figma updates. It compares the installed Desktop app, the local rollout stage from Figma's `settings.json`, winget, the MSI feed, and Figma's staged updater JSON. If the staged updater moves beyond the version confirmed in this investigation, rerun the Figma syntax matrix before raising `FIGMA_PLUGIN_TARGET` above `es2017`.
