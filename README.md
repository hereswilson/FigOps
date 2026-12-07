# FigOps

FigOps is a Figma plugin for multi-platform design handoff. The current v1 build has live task adapters for cataloged providers with plugin-safe issue/work-item APIs, live source-control adapters for ADO, GitHub, GitLab, and Bitbucket, documentation publishers for Confluence, Notion, and Coda, generates web, mobile, token, and documentation-oriented snippets, and supports visual QA overlays against live staging builds. Bitbucket Data Center is treated as source control and should pair with Jira or another tracker for work items. Each provider still advertises only the capabilities implemented in code, so read-only adapters do not pretend to support comments, design-spec push, or handoff-status push.

## Architecture

The plugin uses a vertically sliced modular monolith. Every slice follows Clean Architecture with five layers:

- `Domain`: business entities, value objects, enums, and ports. No external dependencies.
- `Application`: use cases and mediator handlers. Business logic depends on Domain interfaces.
- `Infrastructure`: concrete Figma, Azure DevOps, Jira, storage, HTTP, and codegen implementations.
- `UI`: React components. UI captures input and dispatches commands/queries only.
- `PublicAPI`: commands, queries, events, and return types exposed to other slices.

Cross-module imports are limited to `PublicAPI` contracts. `app/MediatorSetup.ts` registers handlers, and all cross-slice communication flows through the typed mediator.

The Domain layer uses lightweight DDD value objects and factories for invariants that should not leak to adapters: tracked item IDs, branch names, staging URLs, component-map entries, and generic provider profiles. These stay small and functional for the backend-free plugin architecture while keeping invalid domain concepts from reaching Infrastructure.

The UI layer uses TanStack Query to manage plugin-bridge request lifecycle, caching, deduplication, mutation success handling, and invalidation. Slice UI layers own query-option factories for bridge-backed reads, while the app shell owns the shared background-activity status driven by `useIsFetching` and `useIsMutating`. TanStack Query wraps `bridge.send(...)`/`bridge.publish(...)` calls only; it does not replace the Mediator, PublicAPI contracts, Application handlers, or Infrastructure cache. The broader TanStack usage remains UI-scoped and purposeful: Form owns structured settings form state, Table renders the diagnostics capability matrix, Virtual protects long local sync/audit lists, and Pacer debounces high-churn component-map edit settling.

Effect is used as a typed Application/Infrastructure runtime where side effects, dependencies, failures, retries, concurrency, and provider calls need structure. The Domain layer stays mostly pure TypeScript; UI and PublicAPI/plugin-bridge boundaries stay React/Promise/serialization friendly. Application handlers may expose Effect workflows for orchestration, then convert them at the mediator boundary with `Effect.runPromise(...)` or `Effect.runPromiseExit(...)`. Infrastructure adapters may use Effect services, layers, schemas, and transport helpers internally. The current provider boundary uses `core/http/EffectProviderHttp.ts` for schema decoding, typed provider errors, retry policy, timeouts, success-only write handling, GraphQL envelope validation, payload/content-type checks, and redacted decode failures; it also exposes an `EffectProviderHttp` service/layer for new Effect-native workflows. See [effect-architecture.md](docs/effect-architecture.md).

Error handling is centralized at app boundaries, not in a catch-all service. `core/errors/AppError` defines the shared safe error envelope with code, severity, slice, operation, provider, correlation ID, and redaction helpers. The Mediator normalizes thrown handler failures, the plugin bridge serializes only safe redacted envelopes between the Figma sandbox and React UI, and the app shell owns the React error boundary plus TanStack Query live-region presentation. Slice-specific meaning stays inside the slice: Settings owns invalid credentials and unsafe config, Task Management owns provider and item failures, Code Generation owns unsupported framework/snapshot errors, and Visual QA owns iframe/CSP/export failures.

The plugin UI is treated as untrusted input. `app/FigOpsPluginBridgeValidation.ts` registers the exact commands, queries, and externally allowed events that may cross from the React iframe into the Figma sandbox. The bridge rejects unknown message types, internal events, request/event dispatch mismatches, unexpected top-level fields, prototype-pollution keys, oversized strings/arrays, unsafe URLs, and malformed field types before the Mediator invokes any handler. This protects the sandbox side even if a user tampers with local UI state or sends crafted `postMessage` payloads from browser devtools.

Provider trust hardening is centralized in `core/security/TrustedContent.ts`. Provider-supplied URLs must be HTTPS unless they are explicit localhost development URLs, cannot embed credentials, cannot use script/local/blob/data protocols, and can be checked against exact or wildcard host allowlists where a provider boundary knows the expected host. Rich acceptance-criteria links, Figma Dev Resources, provider drift redirects, and Effect transport content handling use this shared policy. Provider text is capped before UI rendering, and provider JSON transport rejects suspicious content types or oversized payloads before DTO decoding. These plugin-side controls reduce damage from malicious or hijacked API responses, but they do not replace TLS, enterprise proxy policy, backend OAuth token custody, webhook signature verification, tenant audit logs, anomaly detection, or alerting.

## Enterprise Pilot Positioning

FigOps is currently best framed as an enterprise design-dev handoff pilot, not a broad public SaaS plugin. The codebase is ready for controlled enterprise pilot validation with trusted teams because it already supports local Figma persistence, hybrid issue tracker/source-control settings, live reads for the full cataloged issue-tracker roster, GitHub/GitLab/Bitbucket source-control metadata, documentation publishing, code generation, implementation intake, visual QA, and strong test/static-analysis guardrails.

The current plugin product does not require a backend for the local Figma handoff workflow. That keeps pilot rollout simpler, but it means customer-specific network and credential choices need to be explicit:

- Credentials are stored locally in Figma `clientStorage`; use least-privilege tokens and clear them on shared machines.
- Enterprise/self-managed hosts can be entered in Settings, but Figma `networkAccess.allowedDomains` is static after plugin import.
- For arbitrary enterprise hosts, use a wildcard manifest only in controlled pilots, or generate customer-specific manifests with explicit domains.
- The optional Cloudflare backend scaffold is the path for mature enterprise rollout with OAuth/SSO, encrypted token custody, tenant configuration, audit trails, webhooks, queue-backed async work, shared caching, polling/realtime job updates, and background sync.

The backend workstream is scaffolded but intentionally thin. `apps/api` contains a Cloudflare Worker-style API boundary with Domain, Application, Infrastructure, and Presentation folders. The Worker exposes `/api/health`, `/api/auth/start`, `/api/auth/callback`, `/api/plugin/session`, `/api/handoff/sync`, `/api/usage`, `/api/webhooks/provider-event`, `/api/jobs/:jobId`, `/api/realtime/session`, and the existing `/v1/projects` route. REST remains the primary plugin command/query boundary. Provider webhook intake is normalized behind an Application use case, queue-backed work uses a `BackendWorkQueue` port, queued status is persisted through a D1-backed `BackendJobStatusRepository`, plugin clients can poll `/api/jobs/:jobId`, and realtime sessions are delegated to a `BackendRealtimeHub` port when a deployed backend supports them. Plugin-facing CORS returns `Access-Control-Allow-Origin: *` so Figma's null-origin iframe can call the API, while `manifest.json` limits release calls to explicit HTTPS/WSS domains plus Wrangler's local dev port in `devAllowedDomains`. `packages/contracts` contains browser-safe shared TypeScript contracts, route constants, billing-plan names, request/response envelopes, transport decisions, job status envelopes, webhook event envelopes, and runtime validation helpers that both the plugin and backend can consume without importing each other's implementation code. Infrastructure now has tested Cloudflare storage adapters for KV-backed plugin sessions, D1-backed usage events and backend jobs, R2-backed generated artifacts, and Queue-backed async work. Real OAuth, secret custody, license checks, quota enforcement, paid/external API calls, provider-specific webhook signature verification, and durable realtime collaboration still require deployed bindings and provider secrets. Wrangler is pinned in the API package scripts through `pnpm dlx wrangler@4.98.0` instead of installed by default because Wrangler pulls native binary packages that require build-script approval under the repo's supply-chain policy.

The Settings UI shows a step-by-step setup wizard, issue tracker/source-control/documentation provider selectors, full default codegen target selection, base URL and repository examples for enterprise providers, the static manifest-domain requirement, and a Run diagnostics action for issue tracker, source-control, and documentation targets. Diagnostics report local setup issues such as missing tokens, invalid base URLs, missing manifest domains, repository/project identifiers, provider-specific repository format errors, and implemented versus permitted capability status in a capability matrix. Every cataloged provider has a provider-specific diagnostic profile with plugin-check guidance, expected token/scope hints, and backend-assisted diagnostic notes. Runtime token-scope probing is modeled as a Domain port, with live non-mutating probes currently implemented for Azure DevOps Cloud/Server, GitHub/GitHub Enterprise, Jira Cloud/Data Center, and Linear; providers without deep plugin probes return explicit provider-specific or backend-assisted guidance instead of silently reporting unknown. Additional provider-specific probes can be added cleanly without changing the UI or mediator contract. The manual Figma runtime checklist documents the remaining validation work before a pilot is considered ready.

## Platform Catalog

The shared platform catalog distinguishes `platformCapabilities` from `implementedCapabilities`. Platform capabilities describe what the external product can support in principle. Implemented capabilities describe what this v1 build currently wires through live adapters. The catalog also tracks `implementedDepth`, `backendFreeTargetDepth`, and `nativeCapabilityGaps` so the team can pursue deep-native integrations without pretending the breadth-first implementation is finished. The legacy `capabilities` field remains as a compatibility alias for platform capabilities, but new logic should choose the explicit field that matches its purpose.

Task reads can merge development metadata from a separately configured source-control provider. When the issue tracker and source-control provider are the same ADO provider, the handler reuses the enriched task read instead of making a redundant development-feed call.

All discussed provider families have setup guidance and an explicit readiness status in [platform-readiness.md](docs/platform-readiness.md). Provider capabilities are intentionally granular: many current adapters can read issues, while only the providers with implemented APIs expose comment writes, source-control metadata, or documentation publishing. The backend-free deep-native strategy is documented in [deep-native-without-backend.md](docs/deep-native-without-backend.md), and backend-required deep-native work is tracked separately in [deep-native-with-backend.md](docs/deep-native-with-backend.md).

Future provider expansions still follow the rollout harness in [provider-adapter-rollout.md](docs/provider-adapter-rollout.md). The current issue-tracker and documentation rollout backlog is empty; new provider capabilities should move through red, green, refactor with official API fixtures before `implementedCapabilities` changes. `src/core/platform/ProviderApiSamples.ts` records the official sample endpoints and live-test mode for every cataloged platform so fixture work can start from vendor documentation instead of invented DTOs.

The backend-free deep-native field discovery pass is active across the live issue/work-item adapter families. `task.discoverNativeFields` routes through a Domain port and provider registry to read native field/status metadata from ADO, Jira, GitHub, GitLab, Bitbucket Cloud, Linear, Asana, monday, Trello, ClickUp, Wrike, Basecamp, Shortcut, Height, YouTrack, Zenhub, Productboard, Aha!, ServiceNow Agile, Jira Align, Rally, Targetprocess, Microsoft Planner/Project, Airtable, Smartsheet, Notion, and Coda. Confluence remains on the documentation metadata path, and Bitbucket Data Center remains source-control-first. This gives FigOps provider-native candidates for acceptance criteria, design spec, handoff status, sprint, staging URL, labels/components/milestones, and workflow states without hard-coded UI-to-adapter coupling.

## Code Generation Targets

The Code Generation slice uses a factory/strategy model. The current v1 build registers compilers for Plain Razor, MudBlazor, Radzen, React JSX, Vue SFC, Angular, Web Components/Lit, Svelte, React Native, Flutter, .NET MAUI, Ionic, Solid JSX, Qwik, Astro, Tailwind HTML, HTML/CSS, Storybook CSF, Style Dictionary tokens, and Component Map schema output.

The next quality jump is a neutral Figma-to-AST and design-token layer so every target improves from the same source model. Implementation intake should follow the same pattern in reverse: parse code/build artifacts into structured implementation models, compare them to the design model, and offer designer-approved updates instead of automatic destructive canvas changes. See [next-quality-jump-roadmap.md](docs/next-quality-jump-roadmap.md).

## Backend-Optional Persistence

The plugin-local v1 workflow stores settings and cache entries locally through Figma `clientStorage` using shared storage/cache ports. Task reads and sprint coverage are cached with short TTLs to improve plugin load time. The optional Cloudflare backend scaffold uses KV for plugin sessions, D1 for usage events and backend job status, R2 for generated assets, and Queues for async backend work while keeping future Redis, database, or API-backed cache adapters isolated to Infrastructure.

The next backend-free resilience goals are plugin-local, not autonomous infrastructure: a resilient outbox for failed comments/spec/status pushes, stale-while-revalidate provider cache, provider health/degraded capability badges, explicit retry/replay UI, local/file-scoped audit timeline, better last-known offline-ish data, document-scoped handoff history on Figma nodes, and "open plugin to sync" workflows. These goals are constrained by the Figma plugin runtime: plugin code runs for interactive current-file work, network calls are gated by `networkAccess.allowedDomains`, and `figma.clientStorage` is local to the user's machine rather than tenant-shared storage. See [deep-native-without-backend.md](docs/deep-native-without-backend.md) and [next-quality-jump-roadmap.md](docs/next-quality-jump-roadmap.md).

## SOLID And TDD

SOLID applies everywhere: handlers, components, adapters, compilers, ports, and tests. Development follows red, green, refactor. Shared-kernel code belongs in `src/core` only after equivalent logic appears 3-4 times and the extraction has its own tests.

Provider adapters now share provider-agnostic Effect HTTP/GraphQL transport helpers while keeping provider DTO schemas and mapping logic in Infrastructure. Task writes are split into comment, handoff-status, and design-spec capability ports so partial providers do not pretend to support operations their APIs have not implemented in FigOps yet.

The Effect standard follows the same boundary rule: Effect may help Application orchestrate use cases and Infrastructure talk to unreliable external systems, but it should not leak into business entities, mediator contracts, React panels, or pure Domain functions. It is useful when it improves typed failure handling, provider DTO validation, retry/timeout behavior, idempotency, success-only write handling, GraphQL envelopes, dependency management, or future backend observability; it is not useful as a blanket rewrite of already-simple deterministic code.

The test strategy follows a testing trophy shape: TypeScript, ESLint, dependency-cruiser, Knip, and architecture linting form the static base; domain/application/infrastructure tests cover business behavior and provider contracts; React component tests cover key panel behavior; Playwright E2E tests cover the real browser-rendered plugin UI bundle through a mocked Figma/plugin bridge; manual Figma checks stay thin and explicit. UI tests include human-computer interaction contracts such as accessible workflow tabs, keyboard activation, progressive disclosure, live-region errors, background async activity, status badges, automated axe accessibility checks, Figma theme-token usage, TanStack Query option contracts, TanStack UI-surface usage, and semantic visual-state regression for the plugin shell. Coverage is measured with Vitest V8 coverage and currently guards the baseline at 72% lines, 71% statements, 64% functions, and 58% branches. The default behavioral and coverage lanes exclude timing-sensitive performance tests because `pnpm test:performance` runs those p95/p99 checks separately in the full verification gate.

Resilience tests use deterministic fuzzing and fault injection without adding a property-testing dependency. The current chaos pass covers secret redaction, malformed plugin bridge messages, corrupted and stale local cache entries, JSON-shaped settings input, generic provider profile normalization, rich-text sanitization, DesignAst construction, and visual-diff invariants. These tests are meant to catch boundary brittleness before broader fuzzing or customer-runtime telemetry is introduced.

Effect-specific tests cover Application-layer workflow exposure with Promise boundary conversion, schema-backed REST and GraphQL provider decoding, malformed DTO failures across all currently implemented network-backed task-management adapters, GraphQL envelope errors, suspicious content-type rejection, oversized payload rejection, success-only provider writes, transient retry behavior, timeout mapping, dependency-boundary containment, decode-error redaction, provider contract validation, and p95/p99 decode overhead.

Mutation testing is available as an opt-in quality gate with Stryker and the Vitest runner. The mutation target is intentionally scoped to high-signal pure/boundary code: AppError redaction, storage-backed cache behavior, generic provider profiles, component-map validation, rich-text sanitization, visual diffing, and DesignAst construction. Use `pnpm test:mutation:dry` to validate the Stryker/Vitest wiring quickly, and `pnpm test:mutation` when you want the slower full mutation score.

Provider contract tests use small DTO fixtures against the actual adapters so URL/header expectations and domain mapping are exercised together. Figma runtime smoke tests import the real plugin sandbox entrypoint with a fake Figma API, covering `showUI`, the UI message bridge, and Dev Mode codegen callback registration without requiring a manual Figma import.

Provider sample-profile tests require every cataloged external platform to list official docs, sample request shapes, and whether live testing is `public-read`, `credentialed-sandbox`, `customer-owned-demo`, or `docs-fixture-only`. Only GitHub and GitLab are currently marked as public read-only smoke-test candidates; all other live provider tests should be opt-in and backed by a disposable sandbox, customer demo instance, or credentialed workspace.

Provider drift tests simulate external API and docs breakages with fake fetchers. They intentionally cover redirected or missing docs pages, untrusted redirect targets, content-type mismatches, provider auth failures, rate limits, server errors, malformed public-read payloads, network errors, skipped non-public canaries, and secret redaction. These checks prove FigOps can produce a safe provider drift report for CI annotations or future alert payloads without putting live network calls into the default test suite. Actual scheduled docs checks, public canaries, sandbox canaries, and alert delivery should remain opt-in until CI or a backend owns the schedule and notification path.

Playwright E2E tests run against Vite and load `tests/e2e/plugin-ui-harness.html`, which mounts the real React entrypoint and responds to `parent.postMessage` bridge requests with safe fixture data. This proves the UI can boot in a real browser, navigate workflow tabs, run Settings diagnostics, and receive bridge responses. It does not replace manual Figma import checks, real `figma.clientStorage`, real canvas selection, or live-provider credential validation. Run `pnpm exec playwright install chromium` once on a new machine before `pnpm test:e2e`.

React Doctor is included as a pinned advisory scanner. Run `pnpm react:doctor` to scan React-specific accessibility, security, performance, and maintainability issues. The script disables telemetry/score sharing, skips dead-code analysis because Figma/Vite plugin entrypoints are non-standard, and does not fail the build while the project establishes a baseline.

Performance checks use p95 and p99 tail-latency budgets. p95 means 95% of sampled operations finish at or below that duration; p99 catches the slowest 1% tail. Local tests keep budgets conservative and deterministic: Domain tests cover hot pure transforms such as visual diffing, rich-text sanitization, Figma snapshot/token extraction, and codegen mapping; Application tests cover orchestration and N+1-style call counts; Infrastructure tests cover cache hits, TTL boundaries, ADO fetch shaping, Jira pagination, and Figma `clientStorage` serialization; PublicAPI tests cover command/query serialization; Core tests cover mediator dispatch, plugin bridge message handling, and storage/cache wrappers. Workflow diagnostics also measure the plugin boot settings model, task panel development-feed merge, large-selection snippet generation, implementation-intake comparison, and Visual QA snapshot comparison. Hot-path diagnostics add larger scale cases for implementation matching, DOM/framework parsers, large component-map codegen, Figma canvas dev-resource fan-out, Visual QA overlay encoding, expanded provider pagination, task read-model merges, settings parse/stringify, rich acceptance-criteria rendering, and Git-style source-control feed shaping. The first optimizations from those diagnostics index component-map/AST lookups during codegen and progressively render long acceptance criteria in the UI. `pnpm test:performance` writes ranked Markdown and JSON reports to `reports/performance/` so p95/p99 values can guide bottleneck work instead of acting only as pass/fail gates. Network-backed provider calls should be tracked separately with telemetry or manual provider tests because local unit tests cannot measure real customer network tails.

Additional static analysis is included for production hardening:

- ESLint 9 with TypeScript, React Hooks, JSX a11y, Testing Library, jest-dom, and Vitest rules.
- dependency-cruiser guards circular imports and Clean Architecture layer direction.
- Knip checks for unused files, dependencies, exports, and unresolved imports while ignoring intentional Domain contract types.
- `jest-axe` runs automated accessibility checks in UI tests.
- Playwright runs browser E2E tests for the plugin UI shell and bridge protocol.
- `pnpm security:osv` runs the official OSV-Scanner CLI when it is installed locally.
- `pnpm security:socket` runs the pinned Socket CLI only when explicitly enabled with `SOCKET_SCAN_ENABLED=1` and `SOCKET_CLI_API_TOKEN`.

TanStack UI packages are pinned for targeted UI concerns: `@tanstack/react-query`, `@tanstack/react-form`, `@tanstack/react-table`, `@tanstack/react-virtual`, and `@tanstack/react-pacer`. Packages are kept on releases allowed by the repo's 24-hour `minimumReleaseAge` policy rather than automatically taking just-published versions.

## Development Runtime

Use Node.js 24.21.0 LTS (recorded in `.nvmrc`) and pnpm 11.5.1. On Windows with NVM, run `nvm install 24.21.0` and `nvm use 24.21.0`. Keep runtime updates subject to the [24-hour dependency rule](docs/dependency-update-governance.md).

## Scripts

- `pnpm test`: run Vitest behavioral tests, excluding the dedicated performance suite.
- `pnpm test:api`: run the backend API scaffold and shared-contract tests.
- `pnpm test:contracts`: run provider DTO contract fixture tests.
- `pnpm test:providers`: run provider rollout, task adapter, app routing, settings catalog, and provider UI tests.
- `pnpm test:runtime`: run manifest readiness and Figma plugin sandbox smoke tests.
- `pnpm test:visual-regression`: run semantic plugin-shell visual-state regression tests.
- `pnpm test:e2e`: run Playwright Chromium E2E tests against the real UI entrypoint and mocked Figma bridge.
- `pnpm test:provider-samples`: verify official sample-endpoint profiles and live-test modes for every cataloged provider.
- `pnpm test:provider-drift`: run deterministic fake-fetch drift simulations for provider docs and public-read canaries.
- `pnpm test:coverage`: run Vitest with V8 coverage, excluding the dedicated performance suite, and enforce the current baseline.
- `pnpm test:mutation:dry`: validate Stryker/Vitest mutation-test wiring without executing mutants.
- `pnpm test:mutation`: run the slower scoped mutation-test suite.
- `pnpm test:performance`: run the p95/p99 layer and workflow performance tests, including ranked diagnostics under `reports/performance/`.
- `pnpm lint`: run module-boundary checks and ESLint.
- `pnpm lint:dependencies`: run dependency-cruiser architecture/dependency rules.
- `pnpm analyze:knip`: run Knip unused-code and dependency analysis.
- `pnpm react:doctor`: run the pinned React Doctor advisory scan.
- `pnpm security:osv`: run OSV-Scanner when the official CLI is installed.
- `pnpm security:socket`: run a guarded Socket full scan/report for `package.json` and `pnpm-lock.yaml`; skipped unless `SOCKET_SCAN_ENABLED=1` and `SOCKET_CLI_API_TOKEN` are set.
- `pnpm typecheck`: run TypeScript checks.
- `pnpm api:typecheck`: typecheck the backend API scaffold.
- `pnpm contracts:typecheck`: typecheck the shared contracts package.
- `pnpm build`: build the Figma UI, plugin sandbox bundle, and copy `manifest.json` to `dist`.
- `pnpm verify:fast`: run TypeScript, lint, and provider-focused tests.
- `pnpm verify:providers`: run provider-focused tests plus dependency-cruiser.
- `pnpm verify:full`: run the full local verification sequence.
- `pnpm verify:ci`: currently aliases `verify:full` for future CI hardening.

## Dependency Security

The repo uses pnpm 11 with supply-chain protections enabled in `pnpm-workspace.yaml`:

- dependency build scripts are denied unless listed in `allowBuilds`;
- exotic transitive dependency sources are blocked;
- newly published package versions are delayed for 24 hours;
- trust policy is set to `no-downgrade`;
- React Doctor's known transitive trust-policy exceptions are listed version-specifically;
- `msgpackr-extract`'s optional native build is explicitly denied;
- the pnpm lockfile should be committed.

OSV-Scanner is intentionally treated as an optional local advisory scanner for now. The wrapper exits successfully with guidance when the official CLI is missing, which keeps local development unblocked while leaving the CI path ready for a stricter installed scanner.

Socket is pinned as a dev-only supply-chain scanner. Its scan wrapper is not included in `verify:full` because Socket free accounts have finite monthly/hourly scan/API quotas. Run it intentionally before releases, dependency upgrades, or CI security checks:

```powershell
$env:SOCKET_SCAN_ENABLED='1'
$env:SOCKET_CLI_API_TOKEN='<token>'
pnpm security:socket
```

## Figma Import

After `pnpm build`, import `dist/manifest.json` into Figma.
