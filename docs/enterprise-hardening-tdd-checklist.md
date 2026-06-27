# Enterprise Hardening TDD Checklist

Use this checklist to turn the steelman hardening plan into concrete red-green-refactor work. Each section separates plugin-local work from backend-required work, names the first red test, and defines the verification lane that proves the work.

## Operating Rule

Do not mark a hardening item complete because the idea is documented. Mark it complete only when at least one focused test, integration spec, governance guard, performance budget, live-provider canary, E2E flow, or manual-verification checklist proves the behavior.

## Provider Depth

- **Plugin-Local:** Pick flagship provider families and deepen them before expanding breadth: ADO Cloud/Server, Jira Cloud/Data Center, GitHub/GitHub Enterprise, GitLab/Self-Managed, and one modern SaaS tracker such as Asana or Linear.
- **Backend-Required:** Jira development metadata through app-style integration, provider webhooks, scheduled canaries, centralized provider drift alerts, and safe write-probe brokering.
- **Red Test:** Add provider-specific contract/diagnostic tests for one missing deep-native capability before changing the adapter.
- **Green Implementation:** Implement the provider adapter/probe behind existing Domain ports and register it through composition.
- **Refactor:** Extract shared REST/GraphQL pagination, auth, decode, or URL helpers only after the same logic appears in 3-4 adapters.
- **Evidence Lane:** `test:providers`, `test:integration`, `test:provider-live:public`, `test:provider-live:sandbox`.
- **Stop Criteria:** The provider setup wizard can explain read/write/capability status and the adapter handles success, empty result, pagination, auth failure, rate limit, malformed JSON, and content-type mismatch.

## Customer Environment Readiness

- **Plugin-Local:** Harden setup wizard diagnostics for token scope, base URL, manifest domain, CORS/CSP, server version, repo/project format, custom fields, and degraded capability badges.
- **Backend-Required:** Shared tenant diagnostics history, organization policy checks, backend-assisted proxy checks, and support-side environment reports.
- **Red Test:** Add a settings-management diagnostic test for one enterprise setup failure that currently produces unclear output.
- **Green Implementation:** Add provider-specific diagnostic guidance, capability checks, and UI copy that tells the user what failed and how to fix it.
- **Refactor:** Consolidate repeated setup copy, base URL parsing, and capability-state formatting into focused helpers.
- **Evidence Lane:** `test:providers`, `test:integration`, `test:governance`, `test:e2e`.
- **Stop Criteria:** A user can distinguish wrong token, unsupported capability, blocked manifest domain, bad base URL, and provider outage without reading logs.

## Backend Boundary

- **Plugin-Local:** Keep backend-free workflows on Figma clientStorage/plugin data and ports. Keep backend route contracts browser-safe in `packages/contracts`.
- **Backend-Required:** OAuth token custody, shared tenant state, webhooks, centralized audit, scheduled sync, billing/licensing, and support diagnostics history.
- **Red Test:** Add backend todo or scaffold tests before introducing a server-owned capability.
- **Green Implementation:** Add the smallest Worker/API route, contract, use case, and storage port needed for the backend capability.
- **Refactor:** Keep plugin/backend DTOs in shared contracts while preventing backend implementation details from leaking into plugin Domain/UI layers.
- **Evidence Lane:** `test:api`, `test:integration`, `test:governance`, `figma:preflight`.
- **Stop Criteria:** The plugin can run without the backend for local workflows, and backend-required capabilities fail explicitly when bindings/secrets are not configured.

## Security

- **Plugin-Local:** Continue hardening plugin bridge validation, provider DTO decoding, URL trust, rich-text sanitization, payload caps, redaction, manifest policy, and supply-chain checks.
- **Backend-Required:** Tenant RBAC, OAuth/SSO, token revocation, webhook signature validation, replay protection, SIEM export, centralized audit, and anomaly alerts.
- **Red Test:** Add a malicious-but-valid provider payload or bridge payload test before changing parsing or trust logic.
- **Green Implementation:** Reject unsafe protocols, redirects, HTML/markdown tricks, huge payloads, credentialed URLs, GraphQL token leaks, and schema-drift payloads with safe diagnostics.
- **Refactor:** Centralize normalization, redaction, serialization, and security policy at app boundaries while leaving provider-specific meaning in slices.
- **Evidence Lane:** `test:governance`, `test:providers`, `test:integration`, `security:osv`, `security:socket`.
- **Stop Criteria:** OWASP/API-relevant risks are either implemented, tested, explicitly backend-required, or not applicable with rationale.

## Designer UX

- **Plugin-Local:** Improve the plugin as a calm designer workflow: clear empty states, progressive disclosure, Figma/provider-native terms, readable diagnostics, accessible status, and smooth handoff continuity.
- **Backend-Required:** Shared team workflow state, cross-user handoff inboxes, support messaging, and tenant-level onboarding analytics.
- **Red Test:** Add a UI/HCI or accessibility test for the confusing workflow state before changing the panel.
- **Green Implementation:** Add or adjust panel state, labels, live-region feedback, keyboard behavior, setup guidance, and responsive layout.
- **Refactor:** Split large panels into focused sections and move repeated UI state shaping into read-model helpers.
- **Evidence Lane:** `test:e2e`, `test:integration`, `test:governance`, `test:visual-regression`.
- **Stop Criteria:** A designer can connect, link, read acceptance criteria, prepare handoff, compare build, and sync without provider-console knowledge.

## Reliability

- **Plugin-Local:** Deepen local outbox, retry/replay, stale-while-revalidate, local audit, handoff history, corrupt-storage recovery, degraded health, and open-plugin-to-sync messaging.
- **Backend-Required:** Durable queues, background workers, scheduled sync, multi-user shared state, centralized audit, and production HA.
- **Red Test:** Add a resilience test for a lost update, corrupt cache, stale provider response, or failed write replay case.
- **Green Implementation:** Persist safe local state, expose retry/discard actions, invalidate queries through mediator events, and show stale/degraded UI states.
- **Refactor:** Keep storage/cache abstractions small and move repeated retry/backoff/read-model logic into shared kernel only when reuse is clear.
- **Evidence Lane:** `test:integration`, `test:governance`, `test:performance`, `test:runtime`.
- **Stop Criteria:** Provider outage or plugin restart does not lose user intent, and every queued/failed write has an explicit user-visible recovery path.

## Testing

- **Plugin-Local:** Keep unit, domain, application, contract, integration, UI, accessibility, runtime, provider, performance, security, resilience, fuzz/chaos, E2E, governance, coverage, mutation, and manual Figma lanes explicit.
- **Backend-Required:** Deployed API smoke, DB migration tests, webhook contract tests, tenant authorization tests, load/soak tests, and production canary alerts.
- **Red Test:** Add or update a governance test when a new source surface lacks the right evidence lane.
- **Green Implementation:** Add the smallest focused test lane evidence before broad behavior or feature work.
- **Refactor:** Remove duplicate test setup and create fixture builders only after repeated setup obscures intent.
- **Evidence Lane:** `test:governance`, `test:integration`, `test:providers`, `test:coverage`.
- **Stop Criteria:** Adding production code without appropriate test evidence turns governance red.

## Performance

- **Plugin-Local:** Treat p50/p95/p99 as decision signals for setup diagnostics, task loads, source-control feed merge, codegen, rich acceptance-criteria rendering, outbox replay, and visual diff.
- **Backend-Required:** Multi-tenant load tests, deployed Worker latency budgets, database/query profiling, queue lag metrics, and regional failover tests.
- **Red Test:** Add a p50/p95/p99 budget or performance report entry for a newly identified hot path.
- **Green Implementation:** Optimize the bottleneck with bounded provider calls, caching, indexed lookup, virtualization, batching, or parse/decode reduction.
- **Refactor:** Keep performance helpers in the performance lane and avoid brittle machine-specific millisecond assertions outside budget tests.
- **Evidence Lane:** `test:performance`, `test:integration`, `test:providers`.
- **Stop Criteria:** Performance reports identify the slowest local hot paths and p50/p95/p99 regressions fail only where they are meaningful.

## Product Scope

- **Plugin-Local:** Tier providers and capabilities: Tier 1 deep native, Tier 2 usable with known gaps, Tier 3 cataloged/scaffolded, Backend-Required, and out of scope.
- **Backend-Required:** Shared product analytics, licensing tiers, tenant entitlement, and admin controls.
- **Red Test:** Add a product/governance test before promoting a provider or capability tier.
- **Green Implementation:** Update catalog metadata, readiness docs, UI labels, and provider diagnostics to match the real supported depth.
- **Refactor:** Reduce catalog duplication and keep theoretical capabilities separate from implemented capabilities.
- **Evidence Lane:** `test:governance`, `test:providers`, `test:integration`.
- **Stop Criteria:** No UI or docs imply a platform capability is production-supported unless adapter code, tests, diagnostics, and setup guidance exist.

## Release And Support

- **Plugin-Local:** Add release readiness, manual Figma Desktop import, provider sandbox checklist, known limitations, support-safe diagnostic export, and deprecation/incident response process.
- **Backend-Required:** Customer support portal, tenant-visible diagnostic history, centralized audit, alert delivery, SLA reporting, and production incident automation.
- **Red Test:** Add a release/governance or preflight test for the missing release artifact, script, or checklist.
- **Green Implementation:** Add the release script, checklist, diagnostic export, or support doc and wire it into focused verification.
- **Refactor:** Keep manual verification separate from automated claims and keep support exports redacted by construction.
- **Evidence Lane:** `figma:preflight`, `test:governance`, `test:runtime`, `test:e2e`.
- **Stop Criteria:** Before a pilot, the package, manifest, Figma import, provider sandbox, live diagnostics, and known limitations have explicit evidence.

## First Pass Order

1. Provider Depth: deepen ADO/Jira/GitHub/GitLab diagnostics and live canaries.
2. Customer Environment Readiness: make setup failure reasons impossible to miss.
3. Release And Support: add pilot readiness and redacted support export.
4. Security: expand malicious provider fixtures where live adapters are deepest.
5. Designer UX: smooth the setup-to-handoff path.
6. Performance: use p50/p95/p99 reports to target the slowest handoff paths.
7. Reliability: add recovery tests around local outbox/cache/history edge cases.
8. Backend Boundary: promote only backend-required work that is blocking enterprise use.
9. Product Scope: tier supported platforms explicitly.
10. Testing: keep governance turning red as new surfaces appear.

## Depth Matrix

Each matrix entry gives enough depth to start a TDD pass without reinterpreting the strategy. Every pass should name the first red test, the primary fixture, the automation lane, any manual evidence, the promotion rule, and when to defer when the work needs backend infrastructure, external credentials, or customer-specific policy.

### Provider Depth Matrix

- **Critical Scenarios:** Tier 1 provider reads task/issue data, reads comments, reads PR/MR/branch/commit metadata, discovers native fields, diagnoses token scopes, and handles on-prem/self-managed base URLs.
- **Failure Modes:** Auth failure, missing scope, rate limit, pagination drift, malformed JSON, content-type mismatch, unexpected redirect, missing custom field, server-version mismatch, and manifest-domain block.
- **Fixture/Data Needs:** primary fixture: official success DTO plus empty, paginated, auth-failure, rate-limit, malformed, and content-type-mismatch fixtures for one provider capability.
- **Acceptance Gates:** first red test: provider contract fails for one missing deep-native capability; automation lane: `test:providers`, `test:integration`, `test:provider-live:public`, `test:provider-live:sandbox`.
- **Release Gate:** promotion rule: provider moves tier only after adapter, diagnostics, setup docs, fixtures, and UI capability state exist; manual evidence: sandbox read probe or customer-owned demo result; defer when OAuth app installation, webhook metadata, or safe writes require backend.

### Customer Environment Readiness Matrix

- **Critical Scenarios:** User enters wrong token, insufficient token, wrong base URL, unallowed manifest domain, wrong repo/project format, blocked iframe/CSP, missing custom field, or unsupported provider capability.
- **Failure Modes:** Generic error copy, raw provider error leakage, ambiguous capability badge, hidden setup step, invalid enterprise URL, and diagnostics that pass while provider calls still fail.
- **Fixture/Data Needs:** primary fixture: diagnostics input for one enterprise setup failure with expected user-facing fix text and safe redacted report.
- **Acceptance Gates:** first red test: connection-diagnostics or UI setup-wizard test asserts specific failure reason and fix; automation lane: `test:providers`, `test:integration`, `test:e2e`, `test:governance`.
- **Release Gate:** promotion rule: every Tier 1 provider has setup examples, diagnostic probes, capability rows, and known limitation copy; manual evidence: run setup wizard against at least one sandbox/customer-owned demo; defer when proxy/VPN or tenant policy cannot be inspected from the plugin.

### Backend Boundary Matrix

- **Critical Scenarios:** Plugin continues backend-free for local workflows, backend scaffold handles health/session/usage/handoff/project routes, and backend-required features fail explicitly until configured.
- **Failure Modes:** Plugin silently depends on backend, backend DTO leaks into plugin Domain/UI, API route accepts invalid payload, unconfigured binding throws raw error, or backend-only feature is implied as plugin-local.
- **Fixture/Data Needs:** primary fixture: shared contract request/response payload with valid, invalid, and storage-unconfigured cases.
- **Acceptance Gates:** first red test: API or backend-todo test proves a backend-required feature is explicit before implementation; automation lane: `test:api`, `test:integration`, `test:governance`, `figma:preflight`.
- **Release Gate:** promotion rule: backend feature has route contract, use case, storage port, safe error envelope, and plugin fallback state; manual evidence: deployed Worker smoke later; defer when OAuth token custody, shared tenant state, webhooks, or centralized audit are required.

### Security Matrix

- **Critical Scenarios:** Malicious provider payload, unsafe URL, hostile rich text, forged bridge message, leaked token, oversized payload, schema drift, dependency advisory, and unsafe manifest domain.
- **Failure Modes:** XSS, unsafe markdown links, prototype pollution, secret in diagnostics, content-type trust bypass, credentialed URL, private-network fetch, GraphQL error token leakage, and unreviewed dependency script.
- **Fixture/Data Needs:** primary fixture: malicious-but-schema-valid provider payload and bridge envelope containing token-shaped data.
- **Acceptance Gates:** first red test: security or provider-contract test fails on unsafe payload before hardening code changes; automation lane: `test:governance`, `test:providers`, `test:integration`, `security:osv`, `security:socket`.
- **Release Gate:** promotion rule: applicable OWASP/API risks are implemented, backend-required, or not applicable; manual evidence: threat-model note for new workflow; defer when tenant RBAC, OAuth revocation, webhook signatures, SIEM export, or anomaly alerts require backend.

### Designer UX Matrix

- **Critical Scenarios:** Designer connects provider, reads acceptance criteria, links selected frame, prepares handoff, reviews generated code/tokens, compares implementation, logs QA mismatch, and replays queued sync.
- **Failure Modes:** Too much provider jargon, unclear empty state, color-only status, hidden advanced settings, no keyboard path, confusing stale/degraded data, and failure copy that does not tell the next action.
- **Fixture/Data Needs:** primary fixture: UI bridge responses for connected, disconnected, degraded, stale, queued-write, and diagnostics-failure states.
- **Acceptance Gates:** first red test: UI/HCI, accessibility, or E2E test captures the confusing state; automation lane: `test:e2e`, `test:integration`, `test:visual-regression`, `test:governance`.
- **Release Gate:** promotion rule: workflow step has accessible status, clear next action, provider-native wording, and responsive layout; manual evidence: Figma Desktop walkthrough; defer when cross-user collaboration or analytics require backend.

### Reliability Matrix

- **Critical Scenarios:** Provider unreachable, plugin closes with queued writes, cache is stale, cache is corrupt, replay fails, replay succeeds, local audit is bounded, handoff history is redacted, and stale state updates after refresh.
- **Failure Modes:** Lost write, duplicate write, unbounded storage, corrupt clientStorage crash, stale data without label, retry storm, hidden failed write, and audit entry leaking secrets.
- **Fixture/Data Needs:** primary fixture: outbox/cache/audit stored values for valid current version, legacy/missing version, malformed JSON, and secret-bearing payload.
- **Acceptance Gates:** first red test: resilience test proves failed write, corrupt cache, or stale provider read recovers safely; automation lane: `test:integration`, `test:runtime`, `test:performance`, `test:governance`.
- **Release Gate:** promotion rule: every local persistence path has versioning, redaction, bounded size, and recovery behavior; manual evidence: close/open plugin sync checklist; defer when durable queues, background workers, shared tenant state, or HA require backend.

### Testing Matrix

- **Critical Scenarios:** New source file, new provider, new backend route, new UI panel, new storage shape, new hot path, new security boundary, and new release artifact.
- **Failure Modes:** Untested source surface, wrong test lane, brittle broad test, missing fixture, stale todo, false governance exception, and manual-only claim without checklist.
- **Fixture/Data Needs:** primary fixture: source-test obligation entry or direct non-meta test naming the new production source.
- **Acceptance Gates:** first red test: governance fails before feature code lands; automation lane: `test:governance`, `test:coverage`, `test:integration`, `test:providers`.
- **Release Gate:** promotion rule: new behavior has the smallest meaningful test evidence and no unreviewed governance exception; manual evidence: explicit manual-verification item when automation cannot reach Figma Desktop; defer when live credentials or customer-owned systems are required.

### Performance Matrix

- **Critical Scenarios:** Large Figma snapshot AST, large component map lookup, rich acceptance criteria rendering, visual diff, provider feed merge, setup diagnostics, outbox read model, and implementation parser.
- **Failure Modes:** N+1 provider calls, repeated component-map scans, unbounded rich text, long UI list render, slow parser, stale-while-revalidate race, and p50/p95/p99 regression hidden by average latency.
- **Fixture/Data Needs:** primary fixture: large realistic snapshot/provider/read-model fixture with known item counts and stable generated report name.
- **Acceptance Gates:** first red test: performance budget or ranked report exposes the target hot path; automation lane: `test:performance`, `test:integration`, `test:providers`.
- **Release Gate:** promotion rule: p50/p95/p99 budget exists for user-visible hot path and report identifies bottleneck before optimization; manual evidence: none unless browser/Figma rendering is required; defer when deployed backend load or regional latency must be measured.

### Product Scope Matrix

- **Critical Scenarios:** Provider tier change, capability promotion, backend-only capability, out-of-scope feature pressure, and competitive-envelope item marked productized.
- **Failure Modes:** UI overpromises provider support, catalog says implemented without adapter, docs hide known gaps, backend-required work marked plugin-local, and feature breadth outruns customer value.
- **Fixture/Data Needs:** primary fixture: provider/capability metadata entry with implemented depth, backend-free target, native gaps, setup notes, and evidence paths.
- **Acceptance Gates:** first red test: product/governance test fails when tier/capability lacks evidence; automation lane: `test:governance`, `test:providers`, `test:integration`.
- **Release Gate:** promotion rule: supported claim requires adapter, tests, diagnostics, docs, UI state, and known limitations; manual evidence: pilot-readiness review; defer when product appetite or customer evidence is missing.

### Release And Support Matrix

- **Critical Scenarios:** Build package, inspect manifest, import in Figma Desktop, run setup diagnostics, run provider sandbox canary, verify codegen, verify Visual QA, export safe diagnostics, and document known limitations.
- **Failure Modes:** Missing built asset, wildcard manifest domain, localhost in release domains, Figma import fails, support export leaks token, stale known-limitations doc, and provider sandbox not tested before pilot.
- **Fixture/Data Needs:** primary fixture: preflight package fixture, manual Figma checklist, sandbox config example, and redacted support diagnostic payload.
- **Acceptance Gates:** first red test: release/preflight/governance test fails for missing artifact, unsafe manifest, or missing pilot checklist; automation lane: `figma:preflight`, `test:runtime`, `test:e2e`, `test:governance`.
- **Release Gate:** promotion rule: package, manual Figma import, provider sandbox, live diagnostics, support export, and known limitations have explicit evidence; manual evidence: signed manual Figma Desktop checklist; defer when tenant-visible support portal, SLA reporting, alert delivery, or centralized audit require backend.

## Engineering Surface Matrix

Use this matrix when the question is not "which hardening dimension?" but "which part of the system is under-tested or under-specified?" Every engineering surface has a surface red test, surface acceptance gate, surface release gate, test lane, data shape, migration/versioning expectation, and runtime boundary.

### Frontend/UI Surface

- **Scope:** React panels, workflow shell, settings wizard, task panel, codegen panel, implementation intake, Visual QA, status badges, forms, tables, virtualized lists, and live-region feedback.
- **surface red test:** UI/HCI, accessibility, or E2E test that captures the missing user state before changing the component.
- **data shape:** PublicAPI read models and bridge DTOs only; no provider DTOs or Infrastructure types.
- **migration/versioning:** UI should tolerate missing optional fields and stale read-model versions during plugin upgrades.
- **runtime boundary:** Browser iframe UI talks through the plugin bridge and TanStack Query; it does not call Figma APIs directly.
- **surface acceptance gate:** Accessible labels, keyboard path, loading/error/empty/degraded states, responsive panel sizing, and query invalidation all have evidence.
- **surface release gate:** `test:e2e`, `test:visual-regression`, `test:integration`, and manual Figma Desktop walkthrough cover the changed workflow.

### Figma Plugin Runtime Surface

- **Scope:** Sandbox entrypoint, `showUI`, Dev Mode codegen callback, plugin parameters, relaunch data, clientStorage, node plugin data, canvas selection/export, and manifest network access.
- **surface red test:** Runtime smoke or preflight test fails for missing Figma API behavior, unsafe manifest domain, or broken bridge response.
- **data shape:** Serializable plugin messages, selection snapshots, plugin-data records, and clientStorage records.
- **migration/versioning:** Stored plugin/client data must be bounded, redacted, and version-tolerant where shape changes matter.
- **runtime boundary:** Figma sandbox owns Figma APIs and posts safe responses to the React iframe.
- **surface acceptance gate:** Fake Figma runtime tests prove `showUI`, bridge handling, Dev Mode registration, storage, and manifest fields.
- **surface release gate:** `test:runtime`, `figma:preflight`, and manual Figma Desktop import are green.

### Backend/API Surface

- **Scope:** Cloudflare Worker router, health/session/usage/handoff/project routes, backend use cases, storage ports, CORS, API envelopes, and unconfigured-backend behavior.
- **surface red test:** API route or backend-scaffold test fails for a missing route, invalid validation, unsafe response, or unconfigured binding.
- **data shape:** Shared request/response contracts from `packages/contracts`; no plugin UI state or provider raw DTOs.
- **migration/versioning:** Future D1/KV/R2 records need explicit schema/version handling before durable production use.
- **runtime boundary:** API routes convert HTTP requests to Application use cases and return safe envelopes.
- **surface acceptance gate:** Valid, invalid, CORS preflight, storage-unconfigured, and safe-error cases are tested.
- **surface release gate:** `test:api`, `contracts:typecheck`, deployed Worker smoke later, and backend-required docs are current.

### Contracts/DTO Surface

- **Scope:** PublicAPI messages, shared plugin/backend contracts, API envelopes, route constants, validation schemas, generated OpenAPI DTO containment, and GraphQL document types.
- **surface red test:** Contract/governance test fails when a DTO leaks across a Clean Architecture boundary or a message lacks registration/evidence.
- **data shape:** Serializable, readonly, versionable DTOs with runtime validation at external boundaries.
- **migration/versioning:** Backward-compatible optional fields first; breaking changes require explicit migration or release note.
- **runtime boundary:** Contracts cross mediator, plugin bridge, backend API, and provider-adapter boundaries; they do not contain behavior.
- **surface acceptance gate:** Typecheck, validation tests, architecture tests, and generated DTO leak guards pass.
- **surface release gate:** `test:governance`, `test:api`, `test:integration`, `generate:openapi` inventory checks, and contract docs stay aligned.

### Domain Model Surface

- **Scope:** Entities, value objects, aggregate-like invariants, domain events, provider capabilities, task identifiers, component maps, visual diff primitives, DesignAst, and ImplementationAst.
- **surface red test:** Domain invariant or characterization test fails before changing business rules or model vocabulary.
- **data shape:** Plain TypeScript domain objects/value objects; no React, Figma, HTTP, DB, Effect runtime, or provider raw DTO dependencies.
- **migration/versioning:** Domain shape changes require adapter/read-model mapping updates and compatibility tests where persisted data depends on them.
- **runtime boundary:** Domain is pure and dependency-free; Application orchestrates effects around it.
- **surface acceptance gate:** Domain tests prove invariants, edge cases, malicious input handling where relevant, and vocabulary consistency.
- **surface release gate:** `test`, `test:governance`, source-test obligations, and architecture boundary checks pass.

### Persistence/DB/Cache Surface

- **Scope:** Figma clientStorage, node plugin data, local outbox, stale-while-revalidate cache, last-known data, handoff history, local audit, and future KV/D1/R2/DB adapters.
- **surface red test:** Storage/resilience test fails for corrupt data, legacy data, size limit, missing version, secret leakage, stale cache, or failed replay.
- **data shape:** Versioned, bounded, redacted records with stable keys and recovery behavior.
- **migration/versioning:** Every durable local/future DB shape that can survive releases needs version or compatibility behavior.
- **runtime boundary:** Storage adapters implement ports; Application sees repositories/cache ports, not clientStorage or DB drivers.
- **surface acceptance gate:** Current, legacy/missing-version, malformed, oversized, and secret-bearing records are handled safely.
- **surface release gate:** `test:runtime`, `test:integration`, `test:performance`, and future DB migration tests are green before persistence changes ship.

### Provider Adapter Surface

- **Scope:** ADO/Jira/GitHub/GitLab/Bitbucket and cataloged provider readers/writers, source-control readers, documentation publishers, diagnostics probes, pagination, decode, auth, and URL builders.
- **surface red test:** Provider fixture/contract/live-harness test fails for the capability or provider error being added.
- **data shape:** Raw provider DTOs stay in Infrastructure and map to Domain/PublicAPI read models.
- **migration/versioning:** Provider API drift is handled through schema decode, fixture updates, and drift reports rather than leaking raw changes inward.
- **runtime boundary:** Adapters own HTTP/GraphQL/provider SDK details and implement Domain ports.
- **surface acceptance gate:** Success, empty, pagination, auth failure, rate limit, malformed payload, content type, and redirect cases are covered.
- **surface release gate:** `test:providers`, `test:integration`, `test:provider-live:public`, `test:provider-live:sandbox`, and setup docs are aligned.

### Messaging/Integration Surface

- **Scope:** Mediator, commands, queries, events, plugin bridge envelopes, app event publisher, query invalidation, outbox replay, and future webhook/service-hook adapters.
- **surface red test:** Mediator/bridge/integration test fails for missing registration, invalid dispatch, unsafe envelope, lost event, or stale query after mutation.
- **data shape:** Serializable messages with safe error envelopes, correlation IDs, and no behavior-bearing objects across boundaries.
- **migration/versioning:** Message shape changes require bridge validation updates and compatibility where UI/runtime can send older optional fields.
- **runtime boundary:** UI sends bridge messages, plugin sandbox routes to mediator, mediator calls registered Application handlers.
- **surface acceptance gate:** Unknown messages, invalid dispatch, unsafe payloads, handler errors, event invalidation, and cross-slice flows are tested.
- **surface release gate:** `test:integration`, `test:runtime`, `test:governance`, and `test:e2e` pass.

### Observability/Support Surface

- **Scope:** AppError, redaction, local audit, provider health, degraded capability badges, copied diagnostics, live-provider reports, support export, and future centralized audit/alerts.
- **surface red test:** Error/support test fails for leaked secret, raw provider payload, missing correlation ID, ambiguous degraded state, or unsupported copy-safe diagnostic.
- **data shape:** Safe envelopes, redacted reports, bounded audit entries, provider finding summaries, and correlation IDs.
- **migration/versioning:** Support exports should be versioned before they become customer-facing artifacts.
- **runtime boundary:** Local plugin diagnostics stay local unless a user explicitly copies/exports them or a backend support channel exists.
- **surface acceptance gate:** Redaction, safe serialization, local audit, provider health, and report summaries are tested.
- **surface release gate:** `test:governance`, security tests, provider live harness tests, and manual support-export review are green.

### Release/Deployment Surface

- **Scope:** Vite UI/plugin builds, manifest copy, Figma import preflight, generated OpenAPI sync, package scripts, pnpm policy, OSV/Socket wrappers, Playwright startup, and future Worker deployment.
- **surface red test:** Release/preflight/governance test fails for missing asset, unsafe manifest, stale generated contract, unreviewed dependency policy, or missing script.
- **data shape:** Build artifacts, manifest JSON, generated clients, coverage reports, performance reports, live-provider reports, and release checklist records.
- **migration/versioning:** Release artifacts should identify plugin/backend version and any storage/contract compatibility notes.
- **runtime boundary:** Build/deploy tooling prepares artifacts; runtime code does not depend on local dev server paths or test fixtures.
- **surface acceptance gate:** Typecheck, lint, tests, security scans, build, preflight, and manual Figma import checklist all have explicit results.
- **surface release gate:** `verify:full`, `figma:preflight`, optional live-provider scripts, and future deployed Worker smoke are green or intentionally deferred.

## Enterprise Readiness Matrix

Use this matrix when a feature is technically implemented but may still be weak as an enterprise product. Every readiness pass should include a readiness red test where automation is practical, readiness evidence where automation is not enough, a review artifact, an operational owner, customer-facing proof, a backend trigger when plugin-only work is insufficient, and an explicit note for work that is not automated.

### Privacy/Legal/Compliance

- **Scope:** Data classification, token handling, provider payload retention, copied diagnostics, customer support exports, audit entries, privacy notices, and future DPA/SOC2/GDPR obligations.
- **readiness red test:** Governance or security test fails when a new persisted/exported field lacks classification, redaction, or retention rationale.
- **readiness evidence:** Threat-model note, data inventory entry, and redacted diagnostic fixture.
- **review artifact:** Privacy/security review note attached to the feature checklist.
- **operational owner:** Security/product owner until a formal compliance owner exists.
- **customer-facing proof:** Public limitations/privacy note that explains what stays local, what may be exported, and what requires backend support.
- **backend trigger:** Shared tenant audit, OAuth custody, centralized logs, retention enforcement, legal export, and deletion workflows.
- **not automated:** External legal review and certification evidence.

### Customer Onboarding And Change Management

- **Scope:** Setup wizard, provider prerequisites, token-scope examples, manifest-domain guidance, rollout steps, training notes, migration guidance, and known limitations.
- **readiness red test:** UI/governance test fails when a supported provider lacks setup guidance, prerequisite text, or clear failure explanation.
- **readiness evidence:** Provider-specific setup fixture, demo walkthrough checklist, and support-safe diagnostics example.
- **review artifact:** Onboarding checklist showing first-run, reconnect, degraded, and failure paths.
- **operational owner:** Product/support owner.
- **customer-facing proof:** Setup guide, quick-start checklist, and troubleshooting copy inside the plugin.
- **backend trigger:** Organization-wide onboarding status, admin-managed configuration, support-side diagnostics history, and tenant policy checks.
- **not automated:** Customer training quality and rollout communications.

### Operational Runbooks

- **Scope:** Provider outage, bad token, API drift, manifest-domain block, build failure, security advisory, failed queue replay, corrupt local storage, and Figma import failure.
- **readiness red test:** Governance test fails when a high-risk workflow lacks a linked runbook or diagnostic export path.
- **readiness evidence:** Runbook entry with symptoms, detection, user impact, mitigation, rollback, and owner.
- **review artifact:** Incident drill or tabletop note for the most likely failure path.
- **operational owner:** Engineering owner for technical incidents, support owner for customer handling.
- **customer-facing proof:** Known-issue language and safe support export instructions.
- **backend trigger:** Central incident dashboards, alerting, webhook replay, support portal, and tenant-wide remediation.
- **not automated:** Human incident judgment and postmortem quality.

### SLOs And Support Metrics

- **Scope:** Setup success, task load latency, provider diagnostics latency, codegen latency, outbox replay success, stale cache age, support export completeness, and p50/p95/p99 user-facing hot paths.
- **readiness red test:** Performance/governance test fails when a user-visible hot path lacks a budget, report, or explicit defer note.
- **readiness evidence:** p50/p95/p99 report, support metric definition, and threshold rationale.
- **review artifact:** SLO worksheet that separates plugin-local expectations from backend/service expectations.
- **operational owner:** Engineering owner for budgets and product/support owner for customer-impact targets.
- **customer-facing proof:** Status/degraded messaging and documented known performance limits.
- **backend trigger:** Centralized metrics, alerting, tenant dashboards, uptime/SLA reporting, and load/soak tests.
- **not automated:** Business-level SLA commitments before production infrastructure exists.

### Feature Flags And Release Control

- **Scope:** Provider capability rollout, experimental Effect/TanStack/adapter work, backend-assisted routes, enterprise-only capabilities, and kill switches for risky integrations.
- **readiness red test:** Governance test fails when a risky or partially supported capability appears in UI without a flag, tier, or explicit capability state.
- **readiness evidence:** Flag matrix, default state, rollback path, and affected test lane.
- **review artifact:** Release-control note showing who can enable, disable, and promote the feature.
- **operational owner:** Product/engineering release owner.
- **customer-facing proof:** Accurate UI labels and docs for beta, limited, degraded, or unsupported states.
- **backend trigger:** Tenant-scoped flags, entitlement checks, remote kill switches, and staged rollouts.
- **not automated:** Product judgment about customer cohort selection.

### Telemetry And Product Outcomes

- **Scope:** Local-only usage insight, optional support diagnostics, funnel events for connect/link/generate/QA/sync, error frequency, provider health, and future anonymized product analytics.
- **readiness red test:** Governance test fails when telemetry claims are added without consent posture, redaction, and local/backend boundary.
- **readiness evidence:** Event taxonomy, privacy rationale, sampling/retention note, and redacted payload fixture.
- **review artifact:** Product-outcome map connecting telemetry to a user or business decision.
- **operational owner:** Product owner with engineering support.
- **customer-facing proof:** Clear explanation of what is collected, what is local, and what is optional.
- **backend trigger:** Cross-user analytics, quota enforcement, billing, tenant reporting, and production error aggregation.
- **not automated:** Interpretation of product signal quality.

### Data Lifecycle And Migration

- **Scope:** clientStorage records, node plugin data, outbox entries, cache records, audit entries, handoff history, future D1/KV/R2 records, schema versions, deletion, retention, and export.
- **readiness red test:** Storage/migration test fails when a durable record lacks version tolerance, size limits, redaction, or recovery behavior.
- **readiness evidence:** Storage key inventory, migration compatibility fixture, and retention/deletion note.
- **review artifact:** Migration plan for any persisted shape change that can survive a release.
- **operational owner:** Engineering owner for schema safety.
- **customer-facing proof:** Known storage limits and reset/export behavior where relevant.
- **backend trigger:** Tenant data deletion, organization-wide retention, audit retention, backup/restore, and database migration management.
- **not automated:** Customer-specific retention policy acceptance.

### Tenant/Admin Model

- **Scope:** Current plugin-local user settings, provider profiles, future organization installs, admin-managed provider configuration, entitlement, RBAC, audit access, and policy enforcement.
- **readiness red test:** Backend-todo or governance test fails when a shared/admin capability is claimed without tenant boundary, role model, and backend trigger.
- **readiness evidence:** Tenant boundary note, role/capability matrix, and plugin-local limitation.
- **review artifact:** Admin workflow sketch or contract test for future backend route.
- **operational owner:** Product owner for roles, engineering owner for enforcement.
- **customer-facing proof:** Documentation explaining which settings are per-user/per-file today and which require backend/admin support.
- **backend trigger:** Shared tenant state, SSO/OAuth, RBAC, centralized audit, licensing, policy enforcement, and admin dashboards.
- **not automated:** Enterprise procurement/security review.

### Disaster And Degradation Strategy

- **Scope:** Provider outage, local storage corruption, plugin restart, failed write replay, stale cached data, degraded capability state, backend unavailable, and Figma runtime limitations.
- **readiness red test:** Reliability test fails when a workflow loses user intent, hides stale data, or has no retry/discard path.
- **readiness evidence:** Degradation-state matrix, recovery-path fixture, and manual close/open checklist.
- **review artifact:** Failure-mode review for the changed workflow.
- **operational owner:** Engineering owner.
- **customer-facing proof:** Visible stale/degraded/queued labels and troubleshooting instructions.
- **backend trigger:** Durable queues, scheduled sync, multi-region failover, shared state recovery, centralized incident alerts, and restore testing.
- **not automated:** Full production disaster-recovery exercise until backend infrastructure exists.

### Documentation Quality

- **Scope:** README, architecture docs, setup docs, provider capability docs, troubleshooting, release notes, known limitations, doctrine notes, backend boundary docs, and manual Figma import checklist.
- **readiness red test:** Docs/governance test fails when new supported behavior lacks discoverable docs or checklist evidence.
- **readiness evidence:** Updated doc section, examples, diagrams where needed, and linked test evidence.
- **review artifact:** Documentation review before pilot/release.
- **operational owner:** Product/engineering owner for technical docs, support owner for troubleshooting docs.
- **customer-facing proof:** Clear setup, usage, limitations, and support-export instructions.
- **backend trigger:** Public docs portal, tenant-specific docs, admin docs, support knowledge base, and status page.
- **not automated:** Clarity of prose beyond testable required sections.

### Developer Experience

- **Scope:** Scripts, workspace structure, generated clients, provider fixture conventions, test lanes, governance errors, local dev server, Worker scaffold, security scans, and contribution workflow.
- **readiness red test:** Governance or script test fails when a new lane, provider, or generated artifact lacks a clear command and ownership path.
- **readiness evidence:** Script inventory, fixture pattern, local setup note, and failed-example output when helpful.
- **review artifact:** DX review for confusing or repeated developer workflows.
- **operational owner:** Engineering owner.
- **customer-facing proof:** Indirect: faster support fixes, accurate release artifacts, and fewer broken capability claims.
- **backend trigger:** Shared preview environments, deployed Worker smoke, generated API client pipeline, and CI-backed live-provider canaries.
- **not automated:** Developer onboarding experience quality without a human walkthrough.

### Internationalization And Localization

- **Scope:** User-facing strings, provider-native terminology, dates/times, numbers, error messages, diagnostics, accessibility labels, and future translated setup/support docs.
- **readiness red test:** UI/governance test fails when new user-facing strings are hardcoded in a way that blocks extraction or inconsistent provider terminology.
- **readiness evidence:** String inventory, terminology map, and date/number formatting note.
- **review artifact:** Localization readiness note for customer-facing flows.
- **operational owner:** Product owner with engineering support.
- **customer-facing proof:** Consistent Figma/provider terminology and locale-safe formatting where implemented.
- **backend trigger:** Tenant locale preferences, translated docs portal, support localization, and localized email/notification workflows.
- **not automated:** Translation quality and regional legal nuance.
