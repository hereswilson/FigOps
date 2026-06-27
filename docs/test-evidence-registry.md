# Test Evidence Registry

This registry grounds FigOps test lanes in source material, applicability notes, and concrete evidence. It is not a bibliography for every assertion. It is the traceability layer for rules that shape architecture, provider integration, security, runtime behavior, accessibility, performance, release readiness, and manual verification.

## Operating Rule

Tests should be backed by the strongest practical source for the behavior they encode. A high-level test lane needs source-backed rationale. A narrow unit test needs a citation only when it encodes a standard, provider contract, security rule, accessibility rule, HCI rule, or architectural policy.

## Source Quality Tiers

1. **official documentation:** Platform, library, provider, or tool documentation for behavior the product depends on.
2. **formal standard:** Standards or verification catalogs such as WCAG, WAI-ARIA, OWASP, NIST SSDF, or similar.
3. **peer/research or measurement-backed guidance:** HCI research, usability heuristics, performance measurements, or empirical local reports.
4. **respected industry guidance:** Durable engineering guidance from recognized practitioners, books, or long-lived industry references.
5. **internal doctrine or product decision:** FigOps-specific decisions, constraints, threat models, and product boundaries.

Core source reference set:

- Figma manifest: https://developers.figma.com/docs/plugins/manifest/
- Figma codegen plugins: https://developers.figma.com/docs/plugins/codegen-plugins/
- OWASP Top 10: https://owasp.org/Top10/
- OWASP ASVS: https://owasp.org/www-project-application-security-verification-standard/
- OWASP ZAP: https://www.zaproxy.org/
- WCAG 2.2: https://www.w3.org/TR/WCAG22/
- WAI-ARIA: https://www.w3.org/WAI/standards-guidelines/aria/
- Nielsen Norman Group usability heuristics: https://www.nngroup.com/articles/ten-usability-heuristics/
- Martin Fowler CQRS: https://www.martinfowler.com/bliki/CQRS.html
- Uncle Bob Clean Architecture: https://blog.cleancoder.com/uncle-bob/2012/08/13/the-clean-architecture.html
- Vitest: https://vitest.dev/
- Playwright: https://playwright.dev/
- Testing Library: https://testing-library.com/
- pnpm supply-chain security: https://pnpm.io/supply-chain-security
- Semantic Versioning: https://semver.org/
- OSV Scanner: https://google.github.io/osv-scanner/
- Socket docs: https://docs.socket.dev/
- Cloudflare Workers: https://developers.cloudflare.com/workers/

## Freshness Policy

- Store a `lastReviewed` date for every registry entry.
- Use a quarterly review cadence for Figma runtime, provider API, security, supply-chain, and backend platform docs.
- Use a semiannual review cadence for architecture doctrine, HCI guidance, accessibility standards, and testing tools unless a breaking change or incident appears sooner.
- Provider API fixtures and generated-client sources should be reviewed when provider drift tests, live canaries, release prep, or customer integration work indicate a mismatch.

## Applicability Notes

Each entry explains why the source applies to a Figma plugin that integrates with external work-tracking/source-control platforms, uses local plugin storage, has optional backend scaffolding, and ships a React UI inside Figma's plugin iframe/runtime constraints.

## Conflict Handling

When sources disagree, record the decision in the relevant doc or checklist. Prefer the most specific runtime source first: official provider/Figma docs, then formal standards, then empirical local evidence, then industry guidance, then internal doctrine. If the decision is product-specific, record the decision and the tradeoff instead of hiding the conflict inside a test.

## Test Data Provenance

Fixtures should identify whether they come from an official sample, synthetic fixture, live public canary, credentialed sandbox, or sanitized customer-owned data. Live or customer-owned data must be redacted before it becomes a checked-in fixture. Synthetic fixtures should stay realistic enough to exercise pagination, missing fields, malformed payloads, auth errors, rate limits, and schema drift.

## MCP Usage Policy

MCP references are advisory. MCP servers can help inspect docs, code, providers, and local artifacts during research or review, but checked-in URLs are authoritative for CI and governance. A test must not fail because an MCP server, browser session, or external documentation host is unavailable. If an MCP resource becomes important, record its purpose here or in the relevant runbook, but keep a stable checked-in source URL or local artifact as the audit trail.

## Evidence Registry

### default

- **Command:** `vitest run --exclude tests/performance/** --exclude tests/integration/** --exclude tests/live-providers/**`
- **Sources:** https://vitest.dev/, https://testing-library.com/, https://kentcdodds.com/blog/write-tests
- **Source Tier:** official documentation; respected industry guidance.
- **Last Reviewed:** 2026-06-06
- **Review Cadence:** semiannual or when Vitest/testing-library major versions change.
- **Applicability:** Default tests are deterministic local feedback for most plugin behavior; expensive, live, and performance-sensitive lanes stay separate.
- **Test Evidence:** `tests/meta/test-harness-manifest.test.ts`, `tests/meta/testing-governance.test.ts`, `tests/meta/source-test-obligations.test.ts`.
- **Manual Evidence:** None required for default local tests.
- **Provenance:** synthetic fixture and local deterministic test data.

### api

- **Command:** `vitest run --config vitest.config.node.ts tests/api tests/contracts`
- **Sources:** https://developers.cloudflare.com/workers/, https://developers.cloudflare.com/d1/, https://developers.cloudflare.com/kv/, https://developers.cloudflare.com/r2/
- **Source Tier:** official documentation.
- **Last Reviewed:** 2026-06-06
- **Review Cadence:** quarterly or before backend deployment work.
- **Applicability:** The backend scaffold targets Cloudflare Workers and shared browser-safe contracts for REST commands/queries, provider webhook intake, queued backend work, job-status polling, and delegated realtime sessions.
- **Test Evidence:** `tests/api`, `tests/contracts`, `packages/contracts`, `apps/api`, `tests/api/backend-transport-router.test.ts`, `tests/contracts/backend-transport-contracts.test.ts`.
- **Manual Evidence:** Deployed Worker smoke is deferred until backend deployment exists.
- **Provenance:** synthetic fixture and contract validation payloads.

### backend

- **Command:** `pnpm test:api && vitest run --config vitest.config.node.ts tests/integration/api-contract-router.integration.test.ts tests/integration/plugin-backend-api.integration.test.ts tests/integration/plugin-backend-transport.integration.test.ts && vitest run tests/performance/backend-performance.test.ts`
- **Sources:** https://developers.cloudflare.com/workers/, https://developers.cloudflare.com/d1/, https://developers.cloudflare.com/kv/, https://developers.cloudflare.com/r2/, https://owasp.org/www-project-application-security-verification-standard/, https://web.dev/vitals/
- **Source Tier:** official documentation; formal standard; measurement-backed guidance.
- **Last Reviewed:** 2026-06-06
- **Review Cadence:** quarterly or before backend deployment work.
- **Applicability:** The backend production-grade scaffold needs deterministic evidence for Worker entrypoint behavior, plugin/backend contract flow, D1 migration shape, payload caps, correlation IDs, redacted observability, rate-limit handling, webhook-secret rejection, queue/job persistence, polling/realtime contracts, and backend p50/p95/p99 budgets before a deployed Worker exists.
- **Test Evidence:** `tests/api/backend-production-hardening.test.ts`, `tests/api/backend-runtime-worker.test.ts`, `tests/api/backend-migrations.test.ts`, `tests/api/backend-transport-router.test.ts`, `tests/api/cloudflare-backend-storage.test.ts`, `tests/integration/plugin-backend-api.integration.test.ts`, `tests/integration/plugin-backend-transport.integration.test.ts`, `tests/performance/backend-performance.test.ts`, `apps/api`, `src/app/backend/PluginBackendClient.ts`.
- **Manual Evidence:** Deployed Worker smoke, real OAuth/provider secret custody, provider-specific webhook signature verification, backend observability, tenant policy, and production HA/SLA are deferred until backend deployment exists.
- **Provenance:** synthetic Worker requests, fake Cloudflare bindings, local deterministic performance measurements, checked-in D1 migration SQL, and shared contract validation payloads.

### contracts

- **Command:** `vitest run --config vitest.config.node.ts tests/provider-contracts`
- **Sources:** https://effect.website/docs, https://valibot.dev/, https://www.martinfowler.com/bliki/ContractTest.html
- **Source Tier:** official documentation; respected industry guidance.
- **Last Reviewed:** 2026-06-06
- **Review Cadence:** quarterly or when provider/API contract strategy changes.
- **Applicability:** Provider DTOs and external messages need stable contract tests before adapter depth expands.
- **Test Evidence:** `tests/provider-contracts`, `tests/architecture/public-api-contracts.test.ts`.
- **Manual Evidence:** Provider docs review before promoting a new deep-native adapter.
- **Provenance:** official sample where available; otherwise synthetic fixture.

### integration

- **Command:** `vitest run --config vitest.config.node.ts tests/integration`
- **Sources:** https://martinfowler.com/bliki/IntegrationTest.html, https://www.enterpriseintegrationpatterns.com/
- **Source Tier:** respected industry guidance.
- **Last Reviewed:** 2026-06-06
- **Review Cadence:** semiannual or when new integration boundaries appear.
- **Applicability:** FigOps uses mediator, plugin bridge, provider adapters, and backend contracts; deterministic integration tests prove production seams without live services.
- **Test Evidence:** `tests/integration/plugin-bridge-mediator.integration.test.ts`, `tests/integration/api-contract-router.integration.test.ts`, `tests/integration/provider-source-control.integration.test.ts`.
- **Manual Evidence:** None for deterministic seam tests.
- **Provenance:** synthetic fixture and mocked fetch responses.

### providers

- **Command:** `vitest run --config vitest.config.node.ts tests/provider-contracts tests/provider-adapters tests/platform tests/settings-management`
- **Sources:** https://learn.microsoft.com/en-us/rest/api/azure/devops/, https://developer.atlassian.com/cloud/jira/platform/rest/v3/, https://docs.github.com/en/rest, https://docs.gitlab.com/api/rest/, https://developer.atlassian.com/cloud/bitbucket/rest/
- **Source Tier:** official documentation.
- **Last Reviewed:** 2026-06-06
- **Review Cadence:** quarterly and before provider promotion.
- **Applicability:** Provider adapters must track official API contracts, token requirements, setup diagnostics, and capability limits.
- **Test Evidence:** `tests/provider-contracts`, `tests/provider-adapters`, `tests/platform`, `tests/settings-management`.
- **Manual Evidence:** Sandbox/customer-owned demo checks before enterprise rollout.
- **Provenance:** official sample, synthetic fixture, credentialed sandbox, or sanitized customer-owned data.

### runtime

- **Command:** `vitest run tests/app/figma-runtime-readiness.test.ts tests/app/figma-runtime-smoke.test.ts tests/app/figma-selected-node-codegen.test.ts tests/app/figma-import-preflight.test.ts tests/core/plugin-bridge.test.ts`
- **Sources:** https://developers.figma.com/docs/plugins/manifest/, https://developers.figma.com/docs/plugins/codegen-plugins/, https://developers.figma.com/docs/plugins/api/figma-clientStorage/
- **Source Tier:** official documentation.
- **Last Reviewed:** 2026-06-06
- **Review Cadence:** quarterly or when Figma manifest/runtime behavior changes.
- **Applicability:** Figma plugins run in sandbox/UI contexts, use manifest-gated network access, and persist local state through plugin APIs.
- **Test Evidence:** `tests/app/figma-runtime-readiness.test.ts`, `tests/app/figma-runtime-smoke.test.ts`, `tests/app/figma-selected-node-codegen.test.ts`, `tests/app/figma-import-preflight.test.ts`, `tests/core/plugin-bridge.test.ts`.
- **Manual Evidence:** `docs/manual-figma-runtime-verification.md`.
- **Provenance:** synthetic Figma runtime fixture and manual Figma Desktop import.

### ui-rubric

- **Command:** `vitest run tests/ui/ui-rubric-evidence.test.ts tests/docs/ui-ux-grading-rubric.test.ts tests/ui/workflow-map-ui-alignment.test.tsx tests/ui/workflow-shell.test.tsx tests/ui/panels.test.tsx tests/ui/designer-polish.test.tsx tests/ui/visual-state-regression.test.tsx tests/ui/settings-progressive-disclosure.test.tsx tests/ui/codegen-progressive-disclosure.test.tsx tests/ui/async-action-guards.test.tsx`
- **Sources:** https://developers.figma.com/docs/plugins/manifest/, https://www.w3.org/TR/WCAG22/, https://www.w3.org/WAI/standards-guidelines/aria/, https://www.nngroup.com/articles/ten-usability-heuristics/, https://playwright.dev/, https://vitest.dev/, https://testing-library.com/
- **Source Tier:** official documentation; formal standard; peer/research or measurement-backed guidance.
- **Last Reviewed:** 2026-06-06
- **Review Cadence:** semiannual or when the UI rubric, workflow map, accessibility policy, Figma runtime, or provider sandbox evidence rules change.
- **Applicability:** The rubric lane converts FigOps UI/UX scoring into auditable evidence for every workflow view and shared UI surface. It covers Figma runtime, accessibility, provider sandbox, visual polish, and workflow comprehension without pretending that real Figma import, assistive-technology review, live provider credentials, designer review, or pilot comprehension can be fully automated.
- **Test Evidence:** `tests/ui/ui-rubric-evidence.test.ts`, `tests/ui/uiRubricEvidenceManifest.ts`, `tests/docs/ui-ux-grading-rubric.test.ts`, `tests/ui/workflow-map-ui-alignment.test.tsx`, `tests/ui/workflow-shell.test.tsx`, `tests/ui/panels.test.tsx`, `tests/ui/designer-polish.test.tsx`, `tests/ui/visual-state-regression.test.tsx`, `tests/ui/settings-progressive-disclosure.test.tsx`, `tests/ui/codegen-progressive-disclosure.test.tsx`, `tests/ui/async-action-guards.test.tsx`.
- **Manual Evidence:** `docs/manual-figma-runtime-verification.md`, `docs/provider-live-testing.md`, `docs/product-activation-pilot-success.md`, `docs/workflows/workflow-audit-report.md`.
- **Provenance:** synthetic UI fixtures, local workflow-map evidence, Playwright browser harness evidence, opt-in credentialed sandbox provider checks, manual Figma runtime verification, and future pilot walkthrough observations.

### visual-regression

- **Command:** `vitest run tests/ui/visual-state-regression.test.tsx tests/visual-qa`
- **Sources:** https://storybook.js.org/docs/writing-tests/visual-testing, https://docs.applitools.com/, https://percy.io/docs
- **Source Tier:** official documentation; respected industry guidance.
- **Last Reviewed:** 2026-06-06
- **Review Cadence:** semiannual or when visual QA workflows change.
- **Applicability:** The plugin validates designer-facing states and Visual QA behavior before a full screenshot infrastructure exists.
- **Test Evidence:** `tests/ui/visual-state-regression.test.tsx`, `tests/visual-qa`.
- **Manual Evidence:** Manual Figma walkthrough for final visual confidence.
- **Provenance:** synthetic UI states and local visual-diff fixtures.

### e2e

- **Command:** `playwright test`
- **Sources:** https://playwright.dev/, https://playwright.dev/docs/test-projects, https://playwright.dev/docs/trace-viewer
- **Source Tier:** official documentation.
- **Last Reviewed:** 2026-06-06
- **Review Cadence:** semiannual or when browser/device matrix changes.
- **Applicability:** Browser E2E catches plugin UI regressions across Chromium, Firefox, WebKit, and mobile viewport approximations.
- **Test Evidence:** `tests/e2e/plugin-ui.e2e.ts`, `playwright.config.ts`.
- **Manual Evidence:** Figma Desktop import remains separate because browser E2E cannot fully emulate Figma runtime.
- **Provenance:** synthetic UI harness fixture.

### product-activation

- **Command:** `vitest run --config vitest.config.node.ts tests/docs/product-activation-pilot-success.test.ts`
- **Sources:** https://www.lennysnewsletter.com/p/what-is-a-good-activation-rate, https://www.lennysnewsletter.com/p/how-to-determine-your-activation, https://www.lennysnewsletter.com/p/five-steps-to-starting-your-plg-motion, https://www.lennysnewsletter.com/p/linears-secret-to-building-beloved-b2b-products-nan-yu, https://www.lennysnewsletter.com/p/how-figma-builds-product, https://www.lennysnewsletter.com/p/from-figma-to-claude-code-and-back, https://www.lennysnewsletter.com/p/finding-product-market-fit, https://www.lennysnewsletter.com/p/how-to-validate-your-b2b-startup, https://www.lennysnewsletter.com/p/wedge, https://www.lennysnewsletter.com/p/scaling-your-b2b-growth-engine, https://www.lennysnewsletter.com/p/the-ux-research-reckoning-is-here, https://www.lennysnewsletter.com/p/finding-your-bullseye-customer-michael-margolis
- **Source Tier:** respected industry guidance; peer/research or measurement-backed guidance.
- **Last Reviewed:** 2026-06-09
- **Review Cadence:** semiannual or before enterprise pilot readiness review.
- **Applicability:** Product activation and pilot success need a leading indicator for designer-visible handoff value, not install/sign-in/settings-save vanity metrics. The lane maps multi-player B2B activation, simpler onboarding, showing value earlier, avoid enterprise bloat, productized workflow lessons, bullseye pilot scope, design partner evidence, one company to love FigOps, wedge focus, B2B validation, manual runtime evidence, credentialed provider sandbox evidence, and CSAT/task-completion learning into release and pilot gates. The Milestone Evidence Matrix keeps every activation step tied to a value signal, evidence required, release rule, and manual pilot walkthrough expectation.
- **Test Evidence:** `tests/docs/product-activation-pilot-success.test.ts`, `tests/app/workflow-map.test.ts`, `docs/product-activation-pilot-success.md`, `docs/workflows/market-backed-workflow.md`, `docs/workflows/workflow-map.md`, `docs/figma-runtime-release-evidence.md`.
- **Manual Evidence:** Manual Figma Desktop/Web import, credentialed provider sandbox checks, manual pilot walkthrough notes, and pilot CSAT/task-completion notes before enterprise pilot claims.
- **Provenance:** checked-in product research links, local workflow evidence, manual runtime ledger, and future pilot observations.

### dast-lite

- **Command:** `playwright test tests/e2e/security-dast.e2e.ts --project=chromium-desktop`
- **Sources:** https://owasp.org/Top10/, https://owasp.org/www-project-application-security-verification-standard/, https://www.zaproxy.org/, https://playwright.dev/
- **Source Tier:** formal standard; official documentation.
- **Last Reviewed:** 2026-06-06
- **Review Cadence:** quarterly or when the plugin bridge, rich text rendering, URL trust policy, or deployed backend security posture changes.
- **Applicability:** The local browser DAST-lite lane simulates hostile provider content and unsafe plugin inputs in the running plugin UI. It is deterministic and does not replace a full DAST scanner against a deployed Worker/API target.
- **Test Evidence:** `tests/e2e/security-dast.e2e.ts`, `tests/e2e/plugin-ui-harness.html`, `tests/security`, `docs/security-owasp-coverage.md`.
- **Manual Evidence:** Full external DAST scanning and penetration testing are deferred until a deployed staging target exists.
- **Provenance:** synthetic malicious provider payloads and local browser execution.

### feature-threat-model

- **Command:** `vitest run --config vitest.config.node.ts tests/security/feature-threat-model.test.ts`
- **Sources:** https://owasp.org/Top10/2025/0x00_2025-Introduction/, https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html, https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html
- **Source Tier:** formal standard; official documentation.
- **Last Reviewed:** 2026-06-09
- **Review Cadence:** quarterly or before enterprise pilot/security signoff.
- **Applicability:** OWASP A06/Insecure Design and ASVS V1 require threat modeling and abuse-case thinking around real features. FigOps needs feature-level coverage for plugin settings, provider payloads, bridge messages, local outbox, Visual QA, source control, and backend scaffold boundaries.
- **Test Evidence:** `tests/security/feature-threat-model.test.ts`, `docs/security-feature-threat-model.md`, `docs/security-owasp-coverage.md`.
- **Manual Evidence:** Security review before enterprise pilot; backend-specific threat model updates before OAuth, webhooks, tenant storage, or deployed Worker claims.
- **Provenance:** OWASP guidance, checked-in FigOps security coverage, synthetic abuse cases, and future pilot/security review notes.

### provider-samples

- **Command:** `vitest run --config vitest.config.node.ts tests/platform/provider-api-samples.test.ts`
- **Sources:** https://learn.microsoft.com/en-us/rest/api/azure/devops/, https://developer.atlassian.com/cloud/jira/platform/rest/v3/, https://docs.github.com/en/rest, https://docs.gitlab.com/api/rest/
- **Source Tier:** official documentation.
- **Last Reviewed:** 2026-06-06
- **Review Cadence:** quarterly or before adding provider fixtures.
- **Applicability:** Sample profiles are intake guardrails before provider adapter fixtures and diagnostics are treated as implemented evidence.
- **Test Evidence:** `tests/platform/provider-api-samples.test.ts`, `src/core/platform/ProviderApiSamples.ts`.
- **Manual Evidence:** Provider docs review for unsupported/scaffolded platforms.
- **Provenance:** official sample and synthetic fixture.

### provider-drift

- **Command:** `vitest run --config vitest.config.node.ts tests/platform/provider-drift-checks.test.ts`
- **Sources:** https://martinfowler.com/bliki/ContractTest.html, https://docs.github.com/en/rest, https://docs.gitlab.com/api/rest/
- **Source Tier:** official documentation; respected industry guidance.
- **Last Reviewed:** 2026-06-06
- **Review Cadence:** quarterly or when live canaries report drift.
- **Applicability:** Provider APIs can move or change; deterministic drift tests prove graceful warnings without network dependencies.
- **Test Evidence:** `tests/platform/provider-drift-checks.test.ts`, `docs/provider-adapter-rollout.md`.
- **Manual Evidence:** Optional provider docs review when drift appears.
- **Provenance:** synthetic fixture and live public canary reports when run.

### provider-live-public

- **Command:** `node scripts/run-provider-live-tests.mjs public-read`
- **Sources:** https://docs.github.com/en/rest, https://docs.gitlab.com/api/rest/, https://developer.atlassian.com/cloud/bitbucket/rest/intro/, https://support.atlassian.com/jira/kb/jira-cloud-jql-search-rest-api-returns-200-ok-without-api-token/, https://www.jetbrains.com/help/youtrack/server/private-and-public-projects.html, https://developer.atlassian.com/cloud/confluence/rest/v2/, https://developer.atlassian.com/cloud/trello/guides/rest-api/authorization/
- **Source Tier:** official documentation.
- **Last Reviewed:** 2026-06-06
- **Review Cadence:** quarterly or before release if live canaries are enabled.
- **Applicability:** Public read-only canaries provide drift signal without credentials or writes. Coverage is provider-specific: full read, source-control read, public demo issue read, documentation read, or metadata-only.
- **Test Evidence:** `tests/live-providers/public-read.live.test.ts`, `scripts/run-provider-live-tests.mjs`.
- **Manual Evidence:** Review live report before acting on provider drift.
- **Provenance:** live public canary.

### provider-live-sandbox

- **Command:** `node scripts/run-provider-live-tests.mjs sandbox`
- **Sources:** https://learn.microsoft.com/en-us/rest/api/azure/devops/, https://developer.atlassian.com/cloud/jira/platform/rest/v3/, https://docs.github.com/en/enterprise-server@latest/rest
- **Source Tier:** official documentation.
- **Last Reviewed:** 2026-06-06
- **Review Cadence:** quarterly or before enterprise/provider pilot.
- **Applicability:** Credentialed sandbox checks are needed for tenant-bound provider permissions, scope diagnostics, and server/on-prem behavior.
- **Test Evidence:** `tests/live-providers/sandbox.live.test.ts`, `docs/provider-live-testing.md`.
- **Manual Evidence:** Customer-owned demo checklist before production claims.
- **Provenance:** credentialed sandbox or sanitized customer-owned data.

### coverage

- **Command:** `vitest run --coverage --exclude tests/performance/**`
- **Sources:** https://vitest.dev/guide/coverage, https://martinfowler.com/bliki/TestCoverage.html
- **Source Tier:** official documentation; respected industry guidance.
- **Last Reviewed:** 2026-06-06
- **Review Cadence:** semiannual or when coverage thresholds change.
- **Applicability:** Coverage thresholds prevent silent erosion but do not replace meaningful source-test obligations.
- **Test Evidence:** `vitest.config.shared.ts`, `tests/meta/testing-governance.test.ts`.
- **Manual Evidence:** Threshold changes require review.
- **Provenance:** local coverage report.

### mutation-dry

- **Command:** `stryker run --dry-run`
- **Sources:** https://stryker-mutator.io/docs/stryker-js/introduction/, https://martinfowler.com/articles/mocksArentStubs.html
- **Source Tier:** official documentation; respected industry guidance.
- **Last Reviewed:** 2026-06-06
- **Review Cadence:** semiannual or when mutation scope changes.
- **Applicability:** Mutation dry-run keeps mutation tooling valid without running a costly campaign.
- **Test Evidence:** `stryker.config.mjs`, `tests/meta/testing-governance.test.ts`.
- **Manual Evidence:** None for dry-run configuration.
- **Provenance:** local mutation configuration.

### mutation

- **Command:** `stryker run`
- **Sources:** https://stryker-mutator.io/docs/stryker-js/introduction/, https://stryker-mutator.io/docs/stryker-js/configuration/
- **Source Tier:** official documentation.
- **Last Reviewed:** 2026-06-06
- **Review Cadence:** release or when high-risk logic changes substantially.
- **Applicability:** Mutation testing is the backstop for sanitizers, cache logic, visual diffing, and other high-risk pure logic.
- **Test Evidence:** `stryker.config.mjs`, `tests/resilience/fuzz-chaos.test.ts`.
- **Manual Evidence:** Review mutation score before release.
- **Provenance:** local mutation campaign.

### governance

- **Command:** `vitest run --config vitest.config.node.ts tests/meta tests/docs`
- **Sources:** https://martinfowler.com/articles/practical-test-pyramid.html, https://martinfowler.com/bliki/TechnicalDebtQuadrant.html, https://continuousdelivery.com/about/
- **Source Tier:** respected industry guidance.
- **Last Reviewed:** 2026-06-06
- **Review Cadence:** semiannual or when governance structure changes.
- **Applicability:** Governance tests make architecture, source-test obligations, docs, security, performance, provider, and release expectations explicit.
- **Test Evidence:** `tests/meta`, `tests/docs`, `docs/testing-governance.md`.
- **Manual Evidence:** Review exceptions and doctrine conflicts.
- **Provenance:** internal doctrine or product decision.

### architecture-value

- **Command:** `vitest run --config vitest.config.node.ts tests/docs/architecture-value-gate.test.ts`
- **Sources:** https://blog.cleancoder.com/uncle-bob/2012/08/13/the-clean-architecture.html, https://ardalis.com/clean-architecture-asp-net-core/, https://alistair.cockburn.us/hexagonal-architecture, https://www.martinfowler.com/bliki/TechnicalDebtQuadrant.html, https://martinfowler.com/bliki/Yagni.html
- **Source Tier:** respected industry guidance; internal doctrine or product decision.
- **Last Reviewed:** 2026-06-09
- **Review Cadence:** semiannual or when a new architecture seam, core package, generated-client boundary, Effect usage pattern, backend boundary, or test lane is added.
- **Applicability:** FigOps has many useful architecture seams. The value-gate ledger prevents Clean Architecture, SOLID, Ports and Adapters, generated clients, Effect, shared kernel, and governance lanes from becoming unowned ceremony by requiring value, evidence, and refactor/removal triggers.
- **Test Evidence:** `tests/docs/architecture-value-gate.test.ts`, `docs/architecture-value-gate.md`, `docs/engineering-doctrine.md`, `docs/core-boundary-map.md`, `tests/architecture`, `tests/meta/test-harness-manifest.ts`.
- **Manual Evidence:** Architecture review when a new seam, port family, core package, or expensive lane is introduced.
- **Provenance:** checked-in doctrine, core boundary map, test harness manifest, and current source structure.

### typescript-diagnostics

- **Command:** `node scripts/check-typescript-diagnostics.mjs`; broader lane: `node scripts/check-typescript-diagnostics.mjs --all-projects`
- **Sources:** https://www.typescriptlang.org/tsconfig/extendedDiagnostics.html, https://www.typescriptlang.org/docs/handbook/compiler-options.html, https://github.com/microsoft/TypeScript/wiki/Performance
- **Source Tier:** official documentation; peer/research or measurement-backed guidance.
- **Last Reviewed:** 2026-06-06
- **Review Cadence:** release or when large refactors, generated API clients, TypeScript major versions, or module-boundary changes affect compiler cost.
- **Applicability:** Split-file architecture should stay measurable. The diagnostics lane tracks file count, type count, type instantiations, memory, check time, and total time so SOLID-oriented file splits can be simplified or recombined when compiler cost becomes a real signal. The source-complexity scan ranks probable causes, and the all-project lane separates root/plugin-test cost from API and shared-contract cost.
- **Test Evidence:** `tests/meta/typescript-diagnostics-script.test.ts`, `tests/docs/typescript-performance.test.ts`, `scripts/check-typescript-diagnostics.mjs`, `scripts/check-typescript-diagnostics.d.mts`, `docs/typescript-performance.md`.
- **Manual Evidence:** Review budget deltas before condensing or further splitting large files.
- **Provenance:** local deterministic compiler diagnostics.

### typescript-diagnostics-all

- **Command:** `node scripts/check-typescript-diagnostics.mjs --all-projects`
- **Sources:** https://www.typescriptlang.org/tsconfig/extendedDiagnostics.html, https://www.typescriptlang.org/docs/handbook/compiler-options.html, https://github.com/microsoft/TypeScript/wiki/Performance
- **Source Tier:** official documentation; peer/research or measurement-backed guidance.
- **Last Reviewed:** 2026-06-06
- **Review Cadence:** release or when workspace project boundaries, backend contracts, generated API clients, or TypeScript major versions affect compiler cost.
- **Applicability:** The all-project lane localizes TypeScript compiler cost across root/plugin-test, API, and contracts projects so optimization work targets the correct boundary instead of treating one aggregate number as enough evidence.
- **Test Evidence:** `tests/meta/typescript-diagnostics-script.test.ts`, `tests/docs/typescript-performance.test.ts`, `tests/meta/test-harness-manifest.ts`, `scripts/check-typescript-diagnostics.mjs`, `docs/typescript-performance.md`.
- **Manual Evidence:** Review per-target budget deltas before changing project includes, generated DTO reach, or workspace typecheck composition.
- **Provenance:** local deterministic compiler diagnostics.

### performance

- **Command:** `vitest run tests/performance`
- **Sources:** https://web.dev/rail/, https://web.dev/articles/vitals, https://react.dev/reference/react/Profiler, https://nodejs.org/api/perf_hooks.html, https://martinfowler.com/articles/useOfMetrics.html
- **Source Tier:** peer/research or measurement-backed guidance; respected industry guidance.
- **Last Reviewed:** 2026-06-06
- **Review Cadence:** release or when hot paths change.
- **Applicability:** FigOps tracks p50/p95/p99/max for user-visible plugin workflows, smallest-unit helpers, Domain/Core hot paths, Application orchestration, Infrastructure/provider boundaries, UI responsiveness, backend routes, local system load/spike/recovery patterns, end-to-end workflow seams, and performance reporting. Runtime reports guide optimization, while profiler tools and the bottleneck decision ledger help turn a slow workflow into a focused TDD target.
- **Test Evidence:** `tests/performance`, `tests/performance/performanceCoverageManifest.ts`, `tests/performance/domain-core-performance.test.ts`, `tests/performance/infrastructure-provider-performance.test.ts`, `tests/performance/ui-performance.test.tsx`, `tests/performance/e2e-workflow-performance.test.ts`, `tests/performance/system-load-patterns.test.ts`, `tests/docs/performance-engineering.test.ts`, `tests/docs/performance-bottleneck-decisions.test.ts`, `docs/performance-engineering.md`, `docs/performance-bottleneck-decisions.md`, `reports/performance`.
- **Manual Evidence:** Review p50/p95/p99 deltas before release.
- **Provenance:** local deterministic measurements.

### security-osv

- **Command:** `node scripts/run-osv-scanner.mjs`
- **Sources:** https://google.github.io/osv-scanner/, https://pnpm.io/supply-chain-security, https://csrc.nist.gov/pubs/sp/800/218/final
- **Source Tier:** official documentation; formal standard.
- **Last Reviewed:** 2026-06-06
- **Review Cadence:** quarterly or during dependency updates.
- **Applicability:** Supply-chain checks reduce dependency and lockfile risk for the plugin/backend workspace.
- **Test Evidence:** `tests/security/osv-scanner-wrapper.test.ts`, `scripts/run-osv-scanner.mjs`.
- **Manual Evidence:** Review advisory output before release.
- **Provenance:** live advisory database when run; local wrapper tests otherwise.

### security-socket

- **Command:** `node scripts/run-socket-scan.mjs`
- **Sources:** https://docs.socket.dev/, https://pnpm.io/supply-chain-security, https://owasp.org/www-project-top-10-ci-cd-security-risks/
- **Source Tier:** official documentation; formal standard.
- **Last Reviewed:** 2026-06-06
- **Review Cadence:** quarterly or during dependency updates.
- **Applicability:** Socket is useful for supply-chain signal but quota-sensitive, so it remains opt-in.
- **Test Evidence:** `tests/security/socket-scan-wrapper.test.ts`, `scripts/run-socket-scan.mjs`.
- **Manual Evidence:** Review scan output when token/quota policy permits.
- **Provenance:** live advisory/scanner service when run; local wrapper tests otherwise.

### dependency-updates

- **Command:** `node scripts/check-dependency-updates.mjs --workspace`
- **Sources:** https://pnpm.io/supply-chain-security, https://semver.org/, https://docs.npmjs.com/cli/v10/configuring-npm/package-json, https://react.dev/blog, https://tanstack.com/query/latest/docs/framework/react/overview, https://effect.website/docs, https://vite.dev/guide/, https://playwright.dev/docs/release-notes, https://orval.dev/
- **Source Tier:** official documentation; formal standard; internal doctrine or product decision.
- **Last Reviewed:** 2026-06-06
- **Review Cadence:** quarterly, during security maintenance, or before dependency update batches.
- **Applicability:** Dependency changes can alter Figma runtime behavior, React UI behavior, provider contract generation, Cloudflare backend behavior, typecheck cost, and supply-chain risk. The deterministic dependency lane keeps exact pins, workspace package manifests, lockfile provenance, `pnpm dlx` tool pins, version-risk classification, documented feature review, breaking-change review, and TDD adoption decisions visible before package or lockfile changes.
- **Test Evidence:** `tests/meta/dependency-update-governance.test.ts`, `scripts/check-dependency-updates.mjs`, `docs/dependency-update-governance.md`, `package.json`, `apps/api/package.json`, `packages/contracts/package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`.
- **Manual Evidence:** Review package release notes, migration guides, and useful new documented features before updating dependencies; run live update discovery only when intentionally reviewing package freshness.
- **Provenance:** local package manifest and lockfile data by default; synthetic outdated fixtures in tests; optional live registry discovery when explicitly run.

### figma-preflight

- **Command:** `node scripts/figma-import-preflight.mjs`
- **Sources:** https://developers.figma.com/docs/plugins/manifest/, https://developers.figma.com/docs/plugins/plugin-quickstart-guide/, https://developers.figma.com/docs/plugins/codegen-plugins/
- **Source Tier:** official documentation.
- **Last Reviewed:** 2026-06-06
- **Review Cadence:** release or when manifest/build output changes.
- **Applicability:** Figma import/package checks catch missing artifacts and unsafe manifest/network settings before manual import.
- **Test Evidence:** `tests/app/figma-import-preflight.test.ts`, `scripts/figma-import-preflight.mjs`.
- **Manual Evidence:** `docs/manual-figma-runtime-verification.md`.
- **Provenance:** local release artifact and manual Figma Desktop import.

### backend-boundary

- **Command:** `vitest run --config vitest.config.node.ts tests/docs/backend-boundary-capability-matrix.test.ts`
- **Sources:** https://developers.cloudflare.com/workers/runtime-apis/bindings/, https://developers.cloudflare.com/workers/platform/storage-options/, https://developers.cloudflare.com/workers/best-practices/workers-best-practices/, https://developers.figma.com/docs/plugins/manifest/, https://developers.figma.com/docs/plugins/how-plugins-run/
- **Source Tier:** official documentation; internal doctrine or product decision.
- **Last Reviewed:** 2026-06-09
- **Review Cadence:** quarterly or before backend deployment, OAuth, webhook, tenant-storage, realtime, or HA work is promoted.
- **Applicability:** The backend scaffold and shared contracts are real, but deployed backend support needs Cloudflare binding evidence, tenant/security evidence, route/use-case proof, and deployment smoke before enterprise backend claims are made. Figma plugin network access remains manifest-gated, so plugin/backend rollout claims must also name the allowed backend domain strategy.
- **Test Evidence:** `tests/docs/backend-boundary-capability-matrix.test.ts`, `docs/backend-boundary-capability-matrix.md`, `docs/deep-native-with-backend.md`, `apps/api`, `packages/contracts`, `tests/api`, `tests/integration`.
- **Manual Evidence:** Deployed Worker smoke, OAuth custody proof, provider-native webhook signature proof, Cloudflare binding review, tenant isolation review, and production HA/SLA evidence are deferred until those capabilities are implemented.
- **Provenance:** official Figma and Cloudflare documentation, local backend route/contracts/tests, and checked-in backend-only rollout specs.

### release-readiness

- **Command:** `vitest run --config vitest.config.node.ts tests/docs/release-readiness-claim-matrix.test.ts tests/docs/release-provider-scope.test.ts tests/meta/agentic-scripts.test.ts`
- **Sources:** https://developers.figma.com/docs/plugins/manifest/, https://developers.figma.com/docs/plugins/codegen-plugins/, https://developers.figma.com/docs/plugins/plugin-quickstart-guide/, https://semver.org/, https://pnpm.io/supply-chain-security
- **Source Tier:** official documentation; internal doctrine or product decision.
- **Last Reviewed:** 2026-06-09
- **Review Cadence:** release or before pilot/public/community/backend-enabled claims.
- **Applicability:** Release readiness must not be inferred from automated green checks alone. The claim matrix separates local development demo, internal pilot, enterprise provider pilot, public Figma Community release, and backend-enabled enterprise release. The provider release-scope matrix separates cataloged providers from release-supported provider claims; cataloged does not mean release-supported. The release evidence script records package artifact provenance for `dist/manifest.json`, `dist/plugin.js`, and `dist/ui.html`.
- **Test Evidence:** `tests/docs/release-readiness-claim-matrix.test.ts`, `tests/docs/release-provider-scope.test.ts`, `tests/meta/agentic-scripts.test.ts`, `docs/release-readiness-claim-matrix.md`, `docs/release-provider-scope.md`, `docs/release-evidence-ledger.md`, `docs/figma-runtime-release-evidence.md`, `docs/provider-live-testing.md`, `docs/backend-boundary-capability-matrix.md`, `scripts/write-release-evidence.mjs`.
- **Manual Evidence:** Manual Figma Web/published import, real Dev Mode codegen, plugin-data/relaunch, credentialed provider sandbox/customer-owned demo evidence, provider scope review, known limitations review, exact artifact provenance, and deployed backend evidence when backend-enabled claims are in scope.
- **Provenance:** checked-in release/runtime/provider/backend ledgers, provider release-scope matrix, local release script output, and future manual runtime/provider evidence.

## Review Cadence

- Quarterly: Figma runtime, provider APIs, backend platform docs, security standards, supply-chain tools.
- Semiannual: architecture doctrine, HCI guidance, accessibility guidance, test tooling policy.
- Release-gated: performance reports, mutation campaign, Figma preflight, manual Figma import, live provider reports when enabled.
- Incident-triggered: provider drift, dependency advisory, Figma runtime change, customer setup failure, security finding, or major UI workflow confusion.
