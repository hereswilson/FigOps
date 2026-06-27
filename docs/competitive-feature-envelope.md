# Competitive Feature Envelope

Checked against official product and developer documentation on 2026-06-04.

This document compares FigOps against adjacent design-token, design-to-code, design-system documentation, Storybook/visual-QA, and site-builder products. The typed source of truth is `src/core/product/CompetitiveFeatureEnvelope.ts`; tests assert every capability here stays documented.

## Position

FigOps should stay a design-dev handoff operating layer.

- Tokens Studio, Supernova, and Specify are strongest at tokens, token sets, theme workflows, and delivery pipelines.
- Anima, Builder Visual Copilot, Locofy, Figma Dev Mode/Code Connect, UXPin Merge, and story.to.design are strongest at code generation, component mapping, production component context, and code/design linking.
- Storybook, Chromatic, Applitools, and Percy are strongest at implementation previews, visual baselines, and CI visual regression.
- zeroheight, Knapsack, and Zeplin are strongest at design-system documentation, component status, releases, and design change/version workflows.
- TeleportHQ, Quest, Plasmic, Framer, and Webflow are useful comparators, but their full site/app-builder direction is not FigOps' product shape.
- FigOps is strongest at hybrid issue/source-control handoff, provider health, local recovery, implementation comparison, visual QA feedback, local audit/history, and provider-catalog governance.

The target is an envelope, not a replacement: borrow mechanics that make handoff more complete, skip features that require a backend/companion until those workstreams exist, and keep full site-builder replacement out of scope.

## Status Legend

- `implemented`: present in product code today.
- `backend-free-next`: feasible in the Figma plugin while it is open, using local storage, Figma document APIs, explicit provider calls, or user-reviewed actions.
- `backend-roadmap`: skip for now; requires backend, managed OAuth/token custody, hosted artifacts, scheduled sync, webhook handling, shared tenant state, CI integration, or a companion app.
- `out-of-scope`: intentionally not part of FigOps unless the product direction changes.

## Availability Legend

The roadmap status above is intentionally separate from implementation availability. The exported category helpers in `CompetitiveFeatureEnvelope.ts` use these values:

- `planned-plugin-local`: feasible without a backend, but no tested contract or workflow exists yet.
- `domain-implemented`: tested Domain/Application primitive, read model, or deterministic artifact builder exists; product placement, mediator wiring, or panel UI may still be pending.
- `plugin-productized`: reachable through the current plugin product surface, such as UI, mediator/PublicAPI, Dev Mode codegen, provider workflow, or app composition.
- `backend-or-companion`: requires backend, CI, OAuth custody, webhooks, hosted artifacts, local filesystem access, or a companion app.
- `out-of-scope`: intentionally excluded from FigOps.

## Evidence Governance

Productized competitive-envelope items need item-level evidence, not just a broad checklist claim. The governance test in `tests/product/competitive-feature-envelope.test.ts` requires every `plugin-productized` capability to map to concrete test evidence plus checklist, docs, or a second focused test lane. `backend-or-companion` items must stay explicitly deferred through backend-only or companion-app classification and a roadmap note; `out-of-scope` items must keep their exclusion rationale.

## Tokens And Delivery

| Capability ID | External Feature | FigOps Status | Envelope Decision |
| --- | --- | --- | --- |
| `design-token-extraction` | Extract reusable token/variable decisions from Figma layers. | `implemented` | Keep using extracted tokens in specs, AST warnings, token JSON, and implementation comparison. Add a better inspector UI. |
| `style-dictionary-token-output` | Produce Style Dictionary-ready token output. | `implemented` | Keep current `.tokens.json` output. Add transform-profile metadata before attempting build execution. |
| `token-set-management` | Organize tokens into token sets. | `backend-free-next` | Add local handoff token sets derived from selected frames, prefixes, component names, and handoff scope. |
| `theme-matrix` | Themes and modes composed from token sets. | `backend-free-next` | Add theme/mode coverage reporting and readiness warnings. Avoid deep theme editing until token inspection is mature. |
| `token-inspector` | Search, inspect, deep inspect, debug, and annotate applied tokens. | `backend-free-next` | Highest-value borrow. FigOps already knows token refs and mismatches; expose them as a first-class panel. |
| `token-remapping` | Rename/remap token references on selected or many layers. | `backend-free-next` | Model remaps as designer-approved intents before any canvas mutation. |
| `living-token-documentation` | Generate living token/spec documentation. | `backend-free-next` | Generate handoff docs that include tokens, specs, task links, PR status, QA findings, and provider diagnostics. |
| `token-sync-review` | Push/pull modal with commit note, diff view, and raw JSON view. | `backend-free-next` | Borrow the review pattern for all FigOps publishes: comments, specs, status, docs, and token artifacts. |
| `branch-and-pr-token-workflow` | Branch selection and pull-request workflow around token changes. | `backend-free-next` | Add branch/PR targeting to publish review where direct provider APIs are safe. |
| `style-dictionary-transform-pipeline` | Transform tokens for development with Style Dictionary tooling. | `backend-free-next` | Generate transform manifests and instructions. Run actual package builds in CI, a companion tool, or the consuming repo. |
| `token-delivery-pipeline-profiles` | Describe token/asset delivery routes to repositories and docs. | `backend-free-next` | Emit delivery-profile metadata with token JSON, Style Dictionary hints, source-control targets, docs targets, and review notes. |
| `remote-token-storage` | Shared remote token storage through Git/cloud/local-hosted providers. | `backend-roadmap` | Managed token custody, scheduled pulls, tenant sync, OAuth, and webhooks need a backend. |
| `managed-token-delivery-pipelines` | Automated token delivery pipelines and generated PRs. | `backend-roadmap` | Treat as a backend design-data delivery service after plugin-local publish review exists. |

## Code Generation And Component Mapping

| Capability ID | External Feature | FigOps Status | Envelope Decision |
| --- | --- | --- | --- |
| `selection-code-snippets` | Generate code from selected Figma nodes. | `implemented` | Keep. This is already in the UI and Dev Mode callback path. |
| `framework-and-style-targets` | React, Vue, HTML, TypeScript/JavaScript, CSS/Tailwind/styling choices. | `implemented` | FigOps has broad framework variety. Add missing styling modes only where they fit snippet/bundle workflows. |
| `ui-library-code-targets` | UI-library output such as MUI, AntD, shadcn/Radix, and related targets. | `backend-free-next` | Add compiler targets behind the existing factory. Start with MUI, Ant Design, and shadcn/Radix. |
| `responsive-readiness` | Auto-layout and responsiveness guidance. | `implemented` | FigOps captures auto-layout, constraints, resizing, and spacing. Add a visible readiness score. |
| `breakpoint-frame-mapping` | Connect mobile/tablet/desktop frames as responsive variants. | `backend-free-next` | Add breakpoint grouping and coverage comparison across mapped frames. |
| `multi-screen-import-envelope` | Import screens/components and combine responsive variants. | `backend-free-next` | Let users classify multiple current-file frames as screens, components, or breakpoint variants for one handoff package. |
| `component-map-and-matching` | Scan/match Figma components to code components. | `backend-free-next` | FigOps has component maps and implementation comparison. Add assisted matching, confidence, overrides, and maintenance workflows. |
| `implementation-comparison` | Compare implementation ASTs to design ASTs. | `implemented` | Preserve as a FigOps differentiator that turns code-back-in into reviewable differences. |
| `code-package-export` | Download/export generated code, assets, and metadata. | `backend-free-next` | Add artifact bundles: snippets, token JSON, component-map schema, docs, handoff metadata, and provider targets. |
| `team-code-instructions` | Team-level codegen preferences and rules. | `backend-free-next` | Add deterministic generation profiles for framework, library, import style, accessibility, and token naming rules. |
| `layer-tagging-interaction-readiness` | Tag layers/components as buttons, inputs, screens, links, forms, and flows. | `backend-free-next` | Add reviewed interaction/readiness tags to DesignAst and surface missing roles, actions, states, and navigation targets. |
| `repo-code-injection` | Inject generated components directly into a project. | `backend-roadmap` | Requires backend, source-provider PR workflow, or VS Code/CLI companion execution surface. |
| `hosted-preview-and-playground` | Hosted generated-app preview/playground. | `backend-roadmap` | FigOps can inspect staging URLs, but hosting generated apps needs backend artifact storage and tenant isolation. |
| `developer-workflow-extensions` | Editor/local-repo workflow extensions. | `backend-roadmap` | Requires a companion app for local filesystem writes and repository-local commands. |
| `ai-assisted-code-personalization` | AI-assisted code customization or agentic codegen. | `backend-roadmap` | Needs backend/agent security work: prompt-injection controls, tenant policy, tool authorization, and audit. |
| `full-site-builder-export` | Full hosted site/app builder output. | `out-of-scope` | Keep out of scope unless FigOps intentionally changes from handoff operating layer to site-builder product. |

## Figma Dev Mode, Storybook, And Production Components

| Capability ID | External Feature | FigOps Status | Envelope Decision |
| --- | --- | --- | --- |
| `code-connect-component-contracts` | Connect Figma components to production component snippets and props. | `backend-free-next` | Add Code Connect-like component contract read models and generators inside the existing component-map path. |
| `code-connect-cli-publishing` | Validate/publish Code Connect files from a repository. | `backend-roadmap` | Plugin can generate reviewed contracts; repository CLI execution belongs in CI or a companion. |
| `component-playground-variants` | Preview mapped variants, props, and component states. | `backend-free-next` | Show Figma variants, implementation props, generated examples, and mapping health without claiming to render production code in Figma. |
| `storybook-live-implementation-preview` | Link or embed Storybook stories as implementation evidence. | `backend-free-next` | Attach Storybook URLs to component-map entries and open them beside specs when CSP permits. |
| `storybook-figma-variant-linking` | Link Figma variants to Storybook stories/args. | `backend-free-next` | Add Storybook story/args fields to component maps and use them in implementation comparison. |
| `production-component-source-of-truth` | Design directly with production code components. | `backend-roadmap` | Requires repository builds, component catalogs, versioning, executable previews, and likely a companion/backend. |
| `code-to-figma-component-sync` | Pull production component states back into Figma. | `backend-roadmap` | Requires source parsing, story execution, canvas mutation policy, and shared version tracking. |

## Documentation, Status, Releases, And Versioning

| Capability ID | External Feature | FigOps Status | Envelope Decision |
| --- | --- | --- | --- |
| `handoff-lifecycle-status` | Component/design status such as ready, changed, implemented, blocked, and needs review. | `backend-free-next` | Promote existing handoff status/history into a first-class lifecycle across canvas, docs, providers, and local history. |
| `design-change-version-compare` | Compare design versions or last handoff state. | `backend-free-next` | Compare selected design against the last reviewed handoff version before publishing. |
| `design-system-doc-status-and-releases` | Component status tables and release notes in docs. | `backend-free-next` | Extend documentation payloads with component status, release summaries, changed links, token coverage, and implementation links. |

## Visual QA

| Capability ID | External Feature | FigOps Status | Envelope Decision |
| --- | --- | --- | --- |
| `visual-qa-baseline-approval` | Accept/reject visual baselines with viewport/theme context. | `backend-free-next` | Add local baseline approval records tied to handoff history, ignored regions, viewport, theme, and QA comments. |
| `ci-visual-regression` | CI visual regression across browsers, branches, viewports, and themes. | `backend-roadmap` | Consume CI visual-test results later through backend event handling, provider webhooks, and tenant audit. |

## FigOps-Native Differentiators To Preserve

| Capability ID | Why It Matters |
| --- | --- |
| `hybrid-provider-handoff` | Lets issue tracker and source control be configured separately, then merges task and PR/branch data in the application layer. |
| `provider-health-and-outbox` | Keeps provider failures visible and recoverable with local outbox, stale cache, degraded capability badges, and open-plugin-to-sync messaging. |
| `visual-qa-feedback-loop` | Connects visual QA findings back into handoff and task-provider workflows. |
| `local-audit-and-handoff-history` | Records bounded, redacted local audit and document-scoped handoff history without pretending to be centralized enterprise audit. |
| `provider-catalog-and-drift-checks` | Tracks provider capabilities, implemented depth, setup guidance, sample docs, and drift checks across the platform catalog. |

## Plugin-Productized Workflows

These capabilities are already available through the current plugin product surface:

- `design-token-extraction`
- `style-dictionary-token-output`
- `token-set-management`
- `theme-matrix`
- `token-inspector`
- `token-remapping`
- `living-token-documentation`
- `token-sync-review`
- `branch-and-pr-token-workflow`
- `style-dictionary-transform-pipeline`
- `selection-code-snippets`
- `framework-and-style-targets`
- `ui-library-code-targets`
- `responsive-readiness`
- `breakpoint-frame-mapping`
- `multi-screen-import-envelope`
- `component-map-and-matching`
- `implementation-comparison`
- `code-package-export`
- `code-connect-component-contracts`
- `component-playground-variants`
- `handoff-lifecycle-status`
- `team-code-instructions`
- `layer-tagging-interaction-readiness`
- `design-change-version-compare`
- `storybook-live-implementation-preview`
- `storybook-figma-variant-linking`
- `visual-qa-baseline-approval`
- `token-delivery-pipeline-profiles`
- `design-system-doc-status-and-releases`
- `hybrid-provider-handoff`
- `provider-health-and-outbox`
- `visual-qa-feedback-loop`
- `local-audit-and-handoff-history`
- `provider-catalog-and-drift-checks`

## Backend-Free Green Contracts

No backend-free capability is currently parked at domain-only availability. The previous six green contracts have been promoted to visible plugin workflows:

- `token-remapping` appears in the Code panel as reviewed remap intents with destructive canvas rewrites disabled until designer review.
- `living-token-documentation` and `design-system-doc-status-and-releases` appear as copyable documentation payloads in handoff preparation.
- `multi-screen-import-envelope` appears in Map as a breakpoint/frame handoff package.
- `design-change-version-compare` appears in Map as a last-handoff comparison summary.
- `storybook-live-implementation-preview` appears in Map as trusted Storybook links and CSP-aware embedded previews.

## Backend Roadmap Items

Skip these until there is a backend, CI integration, or explicit companion-app workstream:

- `remote-token-storage` for shared tenant token storage, OAuth custody, scheduled sync, provider webhooks, and central audit.
- `managed-token-delivery-pipelines` for automated token delivery, generated PRs, and shared design-data state.
- `repo-code-injection` for direct repository mutation or local filesystem writes.
- `hosted-preview-and-playground` for hosted generated previews and public/private preview links.
- `developer-workflow-extensions` for local editor/filesystem workflows.
- `code-connect-cli-publishing` for repository-local Code Connect validation and publishing.
- `production-component-source-of-truth` and `code-to-figma-component-sync` for executable production component catalogs and code-to-design sync.
- `ci-visual-regression` for CI/browser-matrix result ingestion and webhook-driven baselines.
- `ai-assisted-code-personalization` for AI-assisted code generation, agentic updates, and generated-code reasoning.

Figma constraints matter here: plugins are browser/web-technology based, user actions are short-lived, plugins do not run in the background, and network access must be declared in the manifest. That makes interactive plugin-local review workflows appropriate, while autonomous sync, hosted previews, tenant state, and managed token custody belong elsewhere.

## Source Notes

- Tokens Studio: [main docs](https://docs.tokens.studio/), [remote token storage](https://docs.tokens.studio/token-storage/remote/), [push/pull review](https://docs.tokens.studio/token-storage-and-sync/sync-push-pull-changes), [inspect tokens](https://docs.tokens.studio/debug/inspect-tokens), [remap tokens](https://docs.tokens.studio/debug/remap-tokens), [token sets](https://docs.tokens.studio/manage-tokens/token-sets), [themes](https://docs.tokens.studio/manage-themes/themes-overview), [generate documentation](https://docs.tokens.studio/figma/generate-documentation), [Style Dictionary transforms](https://docs.tokens.studio/transform-tokens/style-dictionary).
- Anima: [code settings](https://docs.animaapp.com/docs/1), [shadcn integration](https://docs.animaapp.com/docs/shadcn-figma), [responsive breakpoints](https://docs.animaapp.com/docs/1-responsive-pages), [Dev Mode breakpoints](https://docs.animaapp.com/docs/6-breakpoints), [import from Figma](https://docs.animaapp.com/docs/import-from-figma), [component matching](https://docs.animaapp.com/docs/component-matching-copy), [code injection](https://docs.animaapp.com/docs/code-injection-copy), [Anima API](https://docs.animaapp.com/docs/anima-api).
- Figma: [Dev Mode](https://www.figma.com/dev-mode/), [Code Connect](https://developers.figma.com/docs/code-connect), [Code Connect quickstart](https://developers.figma.com/docs/code-connect/quickstart-guide), [plugin introduction](https://developers.figma.com/docs/plugins/), [network requests](https://developers.figma.com/docs/plugins/making-network-requests/), [manifest/network access](https://developers.figma.com/docs/plugins/manifest/).
- Builder.io Visual Copilot: [AI/design-to-code overview](https://www.builder.io/ai), [Visual Copilot announcement](https://www.builder.io/blog/visual-copilot).
- Locofy: [docs](https://www.locofy.ai/docs/), [tagging basics](https://www.locofy.ai/docs/classic/tagging/basics/).
- Storybook and Chromatic: [Storybook design integrations](https://storybook.js.org/docs/sharing/design-integrations/), [Chromatic Figma plugin](https://www.chromatic.com/features/figma-plugin), [Chromatic visual testing](https://www.chromatic.com/storybook), [Chromatic Storybook docs](https://www.chromatic.com/docs/storybook).
- UXPin Merge and production-component references: [UXPin Merge overview](https://www.uxpin.com/docs/merge/what-is-uxpin-merge/), [UXPin Merge product page](https://www.uxpin.com/merge).
- Supernova and Specify: [Supernova delivery pipelines](https://developers.supernova.io/latest/using-exporters/using-delivery-pipelines-BlKUaNI9), [Supernova tokens](https://learn.supernova-docs.io/latest/design-systems/tokens/tokens-101-ExvYpzLO), [Specify overview](https://docs.specifyapp.com/v1/getting-started/what-is-specify).
- Documentation/status tools: [zeroheight blocks](https://help.zeroheight.com/hc/en-us/articles/35886883399451), [zeroheight component status](https://help.zeroheight.com/hc/en-us/articles/35887043779995-Tracking-component-status), [Knapsack component management](https://www.knapsack.cloud/feature-listing/component-and-pattern-management), [Zeplin overview](https://support.zeplin.io/en/articles/6579140-what-is-zeplin), [Zeplin version control](https://zeplin.io/features/version-control).
- Visual regression tools: [Applitools glossary](https://help.applitools.com/hc/en-us/articles/360007188571-Applitools-Basic-Glossary), [Applitools DevOps](https://applitools.com/platform/devops/), [Percy visual testing](https://percy.io/visual-testing).
- Site/app builder comparators: [TeleportHQ Figma import](https://help.teleporthq.io/en/article/how-to-import-your-designs-from-figma-using-our-plugin-zwoku4/), [Quest docs](https://docs.quest.ai/), [Plasmic Figma import](https://docs.plasmic.app/learn/importing-from-figma/), [Framer](https://www.framer.com/), [Webflow](https://webflow.com/).
