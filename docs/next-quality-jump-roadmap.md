# Next Quality Jump Roadmap

This roadmap turns the next three product ideas into TDD-ready workstreams. The theme is the same across all of them: keep the plugin honest by using structured models, ports, adapters, and designer-approved changes instead of brittle string matching or hidden automation.

## Workstream 1: Smarter Figma-to-AST And Design Tokens

### Goal

Create a richer neutral design model so every compiler target improves from the same source representation.

Today each compiler reads a Figma selection snapshot and performs basic heuristics. The next step is a shared `DesignAst` that captures layout, component identity, variants, tokens, text, states, and constraints before any framework-specific compiler runs.

### Architecture

- **Slice:** `code-generation`
- **Domain:** `DesignAstNode`, `DesignComponentNode`, `DesignTextNode`, `DesignLayoutNode`, `DesignTokenReference`, `DesignVariant`, `DesignInteractionState`
- **Application:** `BuildDesignAstUseCase`, `NormalizeDesignTokensUseCase`, `GenerateSnippetHandler` consuming AST instead of raw snapshot where possible
- **Infrastructure:** `FigmaSelectionSnapshotAstAdapter`, token extraction from Figma variables, component-property extraction, auto-layout mapper
- **UI:** show AST-derived warnings such as unmapped component, missing token, ambiguous layout, unsupported variant
- **PublicAPI:** keep `GenerateSnippetQuery`; optionally add `InspectDesignModelQuery`

### TDD Plan

1. **Done:** Domain test converts a realistic Figma auto-layout frame into a stable `DesignAst` tree with row/column direction, gap, padding, alignment, and token refs.
2. **Done:** Implement the smallest AST builder that passes the fixture.
3. **Refactor:** Move repeated layout/token helpers into the shared kernel only if the same logic appears across 3-4 places.
4. **Done:** Compiler contract test proves React, Razor, Vue, and Tailwind outputs all consume the same AST fixture for layout direction.
5. **Done:** Route `GenerateSnippetHandler` through a `DesignAstBuilder` port and `FigmaSelectionSnapshotAstAdapter`.
6. **Done:** Performance test asserts large snapshots build AST in bounded linear work with p50/p95/p99 budgets.
7. **Done:** Add deterministic warning tests for missing tokens, ambiguous layouts, unsupported variants, and component-state extraction.
8. **Done:** Route component props, variants, and token values through the AST model.
9. **Done:** Add constraints/resizing metadata to the snapshot and AST model.
10. **Done:** Route constraints/resizing metadata into React JSX, Razor/MudBlazor/Radzen, and Tailwind HTML output.

### Done Criteria

- The compiler factory can receive one normalized design model and produce multiple framework outputs.
- Component dictionary mappings attach to AST nodes before framework compilation.
- Token names, literal values, and fallback values are represented separately.
- Layout and component warnings are deterministic and test-covered.
- Existing compiler tests still pass.

## Workstream 2: Structured Implementation Intake And Comparison

### Goal

When implementation comes back from a PR, build, Storybook story, or live URL, parse it into a neutral implementation model and compare it against the design model. The first version should flag differences and offer designer-approved actions, not blindly mutate the canvas.

### Architecture

- **New Slice:** `implementation-intake`
- **Domain:** `ImplementationAst`, `ImplementedComponent`, `ImplementedProp`, `ImplementedToken`, `ImplementedLayout`, `ImplementationDifference`, `DesignerApprovalAction`
- **Application:** `ParseImplementationUseCase`, `CompareImplementationToDesignUseCase`, `ApproveDesignUpdateUseCase`
- **Infrastructure:** parsers/adapters for PR files, Storybook CSF, Style Dictionary JSON, DOM snapshots, and later framework-specific AST parsers
- **UI:** comparison panel with grouped differences and approve/reject controls
- **PublicAPI:** `CompareImplementationQuery`, `ApproveDesignUpdateCommand`, `ImplementationComparedEvent`

### TDD Plan

1. **Done:** Domain test compares a design AST button variant to an implementation AST button variant and reports a variant mismatch.
2. **Done:** Implement deterministic diff logic with stable difference IDs.
3. **Done:** Application test proves comparison does not write to Figma without an explicit approval command.
4. **Done:** Add approval command handler that emits an intent, not a direct canvas mutation.
5. **Done:** Infrastructure parser test reads a small JSX/Razor-like fixture into `ImplementationAst`.
6. **Done:** Implement one component-tag parser adapter.
7. **Done:** UI test renders differences with approve/keep actions and live-region feedback.
8. **Done:** Add Storybook CSF parser for `args` and `render` fixtures.
9. **Done:** Add Razor parser coverage for enum-like props, boolean string props, and child text.
10. **Done:** Add DOM snapshot parser for exported HTML attributes, classes, boolean attributes, and text.
11. **Done:** Add React, Vue, Svelte, and Angular source parsers behind the same `ImplementationParser` port.
12. **Done:** Add parser registry and UI source-type selection.
13. **Done:** Extend `ImplementationAst` and comparison logic for tokens, layout, and states.
14. **Done:** Extend DOM snapshot parsing for implementation tokens, layout direction, spacing, resizing, and states.
15. **Done:** Group UI differences by component and severity.
16. **Next Red:** Add deeper parser support for complex Storybook composition, Razor expressions, DOM hierarchy/layout, and full framework AST traversal.

### Done Criteria

- Code intake creates structured `ImplementationAst`, not raw text diffs only.
- Comparison produces stable, reviewable differences.
- Designer-approved updates are explicit commands.
- The slice communicates with Task Management through PublicAPI/Mediator only.
- No automatic destructive canvas updates.
- Parser selection is routed by `sourceKind` instead of hard-coded UI assumptions.

## Workstream 3: Provider Adapter Rollout

### Goal

Make adding each cataloged provider a repeatable process: write adapter, tests, and register implementation. The platform catalog should continue to distinguish what a platform can do from what FigOps has implemented.

### Architecture

- **Slice:** `task-management`
- **Domain:** existing tracker/source-control ports stay the contract
- **Application:** handlers remain provider-agnostic
- **Infrastructure:** one adapter per provider family, for example `GitHubSourceControlAdapter`, `GitLabSourceControlAdapter`, `LinearTaskTrackerAdapter`
- **UI:** provider availability badges use `implementedCapabilities`, not theoretical `platformCapabilities`
- **PublicAPI:** existing task/source-control commands and queries should remain stable

### Adapter Implementation Recipe

For each provider:

1. Add provider-specific DTOs inside that provider adapter file or folder.
2. Add HTTP fixture tests for success, pagination, auth failure, rate-limit response, and empty result.
3. Map provider data into the existing Domain entities.
4. Register the adapter in `MediatorSetup`.
5. Flip only the relevant `implementedCapabilities`.
6. Add one UI/provider-status test if the visible behavior changes.

### TDD Plan

1. **Red:** Provider catalog test expects `implementedCapabilities` to remain false for unsupported providers.
2. **Done:** Adapter test for the next provider fixture, starting with GitHub source-control feed because it unlocks common hybrid flows.
3. **Done:** Implement the provider adapter behind `ISourceControlReader`.
4. **Done:** Composition-root test expects GitHub source control to route to the live adapter.
5. **Done:** Register the adapter and update `implementedCapabilities`.
6. **Done:** Extract shared provider HTTP/GraphQL transport helpers only after repetition appeared across adapters.
7. **Done:** Split task write capability ports so comment-only providers do not implement unsupported handoff/design-spec methods.
8. **Next Refactor:** Move provider DTOs/mappers into per-provider folders once the adapter files become harder to scan.

### Suggested Provider Order

1. Done: GitHub source control
2. Done: GitHub Enterprise Cloud/Server source control through configurable API base URL
3. Done: GitLab.com source control
4. Done: GitLab Self-Managed source control through configurable API base URL
5. Done: Bitbucket source control
6. Done: Linear issue tracking
7. Done: Asana issue tracking
8. Done: remaining cataloged issue-tracker adapters
9. Done: Confluence, Notion, and Coda documentation publishing

### Done Criteria

- Each live provider has adapter tests before registration.
- Unsupported providers still fail clearly.
- Implemented capability metadata matches registered adapters.
- The Application layer never switches on provider-specific DTOs.
- No provider adapter imports UI or another slice's internals.

## Workstream 4: Plugin-Local Resilience And Sync

### Goal

Make the backend-free plugin feel resilient while staying honest about Figma's runtime limits. The plugin can help users recover from failed writes, reuse last-known data, and see degraded provider state while a file is open. It cannot run autonomous background infrastructure when the user has not opened the plugin.

### Architecture

- **Slices:** primarily `task-management`, `settings-management`, and `visual-qa`
- **Domain:** `OutboxEntry`, `OutboxStatus`, `ProviderHealthSnapshot`, `LocalAuditEvent`, `DocumentHandoffHistory`
- **Application:** enqueue failed writes, replay pending sync items, mark stale provider data, record local audit events, publish mediator events after retries
- **Infrastructure:** `clientStorage` outbox/cache/audit repositories, Figma plugin-data handoff history adapter, provider health diagnostics snapshots
- **UI:** failed-write queue, retry/discard controls, stale data indicators, degraded capability badges, "open plugin to sync" notices
- **PublicAPI:** explicit queries/commands for outbox list/retry/discard, provider health, local audit timeline, and document handoff history

### TDD Plan

1. **Red:** Domain tests model outbox entry lifecycle: pending, retrying, succeeded, failed, discarded.
2. **Red:** Application test proves failed comment/spec/status pushes enqueue redacted outbox entries with idempotency keys.
3. **Red:** Infrastructure test persists outbox entries through `clientStorage` and survives corrupted entries as safe misses.
4. **Red:** UI test renders failed writes with retry, discard, and copy-safe-diagnostics actions.
5. **Red:** Cache test proves stale-while-revalidate returns last-known task/source-control data immediately and marks it stale while refresh runs.
6. **Red:** Provider health test maps auth/scope/rate-limit/manifest/content-drift failures into degraded capability badges.
7. **Red:** Audit timeline test records local user actions with redacted payload summaries and correlation IDs.
8. **Red:** Figma node history test stores bounded handoff history on selected nodes without secrets or oversize plugin data.
9. **Red:** UI test shows "open plugin to sync" copy when pending local work or stale data requires an interactive plugin session.
10. **Refactor:** Extract shared local persistence helpers to `core` only after outbox/cache/audit/history repeat the same serialization or corruption handling 3-4 times.

### Done Criteria

- Failed writes are recoverable by the user without pretending background sync exists.
- Last-known provider data is visibly stale, not silently fresh.
- Provider degradation is visible and capability-specific.
- Local audit/history data is bounded, redacted, and file/user scoped.
- All sync language says the plugin must be opened for local replay/refresh.

## Workstream 5: Competitive Feature Envelope

### Goal

Envelope the useful feature families from Tokens Studio, Anima, Figma Dev Mode/Code Connect, Builder Visual Copilot, Locofy, Storybook/Chromatic, UXPin Merge, Supernova, Specify, zeroheight, Knapsack, Zeplin, Applitools, Percy, and adjacent site-builder tools while preserving FigOps' role as the design-dev handoff operating layer. FigOps should deepen token/codegen/readiness/status/implementation-preview workflows, but it should not become a full token-authoring clone, site builder, production-component design tool, or unsafe plugin-only repo mutation surface.

### Architecture

- **Slices:** primarily `code-generation`, `implementation-intake`, `documentation-management`, `task-management`, and `settings-management`
- **Core:** `CompetitiveFeatureEnvelope` tracks current, backend-free-next, and backend-roadmap capability status, plus availability categories for planned plugin-local, domain-implemented, plugin-productized, backend/companion, and out-of-scope work.
- **Domain:** token inspection read models, responsive frame groups, artifact bundles, publish review payloads, component-map suggestions, Code Connect-like component contracts, handoff lifecycle states, Storybook story links, visual baseline approvals, token-remap intents
- **Application:** build token inspection, readiness scoring, artifact bundle, publish review, component-map suggestion, handoff lifecycle, design-change compare, and visual-baseline approval use cases
- **Infrastructure:** Figma selection/frame adapters, documentation provider publishers, source-control branch/PR target adapters, Storybook URL/CSF adapters, optional future backend/CI/companion adapters
- **UI:** token inspector, publish-review modal, responsive readiness panel, component-map workbench, component contract/details view, Storybook preview links, visual-baseline approval surface, artifact bundle view

### TDD Plan

1. **Done:** Add a typed competitive feature envelope that classifies Tokens Studio, Anima, Figma Dev Mode/Code Connect, Builder Visual Copilot, Locofy, Storybook/Chromatic, UXPin Merge, Supernova, Specify, zeroheight, Knapsack, Zeplin, Applitools, Percy, site-builder comparators, and FigOps-native differentiators.
2. **Done:** Add doc-sync tests so every modeled feature is documented in `docs/competitive-feature-envelope.md`.
3. **Done:** Add availability grouping tests and helpers so domain-implemented primitives are separated from plugin-productized workflows.
4. **Done:** Added `token-inspector` Domain/Application tests for selected-node and deep-child token references, fallback values, and implementation mismatches.
5. **Done:** Added `token-sync-review` and generic publish-review tests for summary, diff, raw payload, provider target, commit-style note, branch/PR target context, and local outbox handoff drafts.
6. **Done:** Added `code-connect-component-contracts` tests for mapped component identity, props, variants, snippets, and source evidence.
7. **Done:** Added `handoff-lifecycle-status` and `design-change-version-compare` tests for ready/changed/implemented states and compare-against-last-handoff summaries.
8. **Done:** Added `responsive-readiness`, `breakpoint-frame-mapping`, `layer-tagging-interaction-readiness`, token-set, theme/mode coverage, and token-remap intent tests.
9. **Done:** Added `component-map-and-matching`, `component-playground-variants`, and `storybook-figma-variant-linking` tests for suggested mappings, confidence, manual overrides, Storybook story/args links, and persistence.
10. **Done:** Added `visual-qa-baseline-approval` tests for accepted/rejected baselines, ignored regions, viewport/theme context, and handoff-history links.
11. **Done:** Added `ui-library-code-targets` and `team-code-instructions` compiler/profile contract tests for MUI, Ant Design, shadcn/Radix, import style, accessibility, and token naming.
12. **Done:** Added `code-package-export`, Style Dictionary/styling target, and `token-delivery-pipeline-profiles` tests for snippet/token/schema/doc/handoff bundles and delivery-profile manifests.
13. **Done:** Added `living-token-documentation` and `design-system-doc-status-and-releases` tests that render publishable status/release documentation payloads without requiring a backend.
14. **Done:** Productized the plugin-local competitive envelope through panel workflows: Code panel handoff preparation, Map component-map suggestions/playground, Task handoff status controls, and Visual QA baseline approval.
15. **Done:** Productized the app shell around the actual handoff journey with a Handoff Home, selection-aware empty state, guided workflow stepper, contextual next action, pending sync drawer, Figma parameter/relaunch context, and plugin resize presets.
16. **Done:** Promoted the remaining backend-free domain contracts to plugin-productized workflows: token remapping, living token documentation, multi-screen import envelope, design-change/version compare, Storybook live implementation preview, and design-system release docs.
17. **Backend Roadmap:** Keep `remote-token-storage`, `managed-token-delivery-pipelines`, `repo-code-injection`, `hosted-preview-and-playground`, `developer-workflow-extensions`, `code-connect-cli-publishing`, `production-component-source-of-truth`, `code-to-figma-component-sync`, `ci-visual-regression`, and `ai-assisted-code-personalization` as backend, CI, or companion workstreams until those ports exist.

### Done Criteria

- The feature envelope stays test-covered and documentation-backed.
- The availability category stays explicit so no domain-implemented primitive is presented as productized without a visible plugin workflow.
- Backend-free features remain explicit user actions that work while the plugin is open.
- Backend-roadmap features are not presented as plugin-local capabilities.
- FigOps-native differentiators stay visible in the roadmap and UI.
- New token/codegen/status/preview/QA features reuse existing slice boundaries, provider ports, and reviewable handoff patterns.
- Full site/app-builder export remains explicitly out of scope.

## Backend Readiness Notes

These workstreams can still start without a backend. A backend becomes useful when the work needs OAuth, webhooks, shared tenant state, encrypted token custody, or background sync.

When backend work starts, use the same TDD pattern:

1. define ports in Domain/Application,
2. write adapter contract tests,
3. implement the cheapest backend adapter that passes,
4. keep Figma `clientStorage` as the backend-free local adapter.
