# Feature-Level Threat Model

This threat model fills the OWASP A06/Insecure Design and ASVS V1 gap for FigOps enterprise pilot signoff. It is scoped to the current Figma plugin plus Cloudflare Worker-style backend scaffold. It does not claim backend tenant security, OAuth custody, webhook trust, SIEM, or production HA until those capabilities are implemented and evidenced.

## Source Basis

Primary security sources reviewed for this increment:

- OWASP Top 10 2025 introduction and category framing: https://owasp.org/Top10/2025/0x00_2025-Introduction
- OWASP Input Validation Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html
- OWASP Logging Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html

Checked-in FigOps sources:

- `docs/security-owasp-coverage.md`
- `docs/deep-native-without-backend.md`
- `docs/deep-native-with-backend.md`
- `docs/product-activation-pilot-success.md`
- `docs/figma-runtime-release-evidence.md`

Operating rule: every external input is untrusted, including provider payloads, plugin bridge messages, rich text, URLs, stored plugin data, local outbox entries, backend webhook envelopes, and copied diagnostics.

## Connect and settings

- **Threats:** credential or token leak, unsafe provider URL, manifest-domain mismatch, overbroad token scope, local shared-machine exposure.
- **Current controls:** Settings validation, provider setup guides, least-privilege token guidance, trusted provider base URL checks, manifest-domain diagnostics, redaction before diagnostics cross UI/support boundaries.
- **Automated evidence:** `tests/settings-management/settings.test.ts`, `tests/settings-management/connection-diagnostics.test.ts`, `tests/settings-management/connection-permission-probe.test.ts`, `tests/core/provider-endpoint-trust.test.ts`, `tests/security/owasp-hardening.test.ts`.
- **Residual risk:** Figma `clientStorage` is local user/machine persistence, not managed enterprise secret custody. OAuth, SSO, token rotation, tenant policy, and shared audit require backend work.

## Task linking and acceptance criteria

- **Threats:** malicious provider payload, script/event-handler rich text, unsafe provider URL, oversized payload, stale or corrupted linked-task plugin data.
- **Current controls:** Provider DTO schema decoding, rich-text sanitization, trusted URL filtering, bounded Figma plugin-data storage, safe AppError serialization, last-known data labeling.
- **Automated evidence:** `tests/task-management/rich-text-content.test.tsx`, `tests/provider-contracts/effect-provider-adapters.test.ts`, `tests/task-management/task-management-figma-canvas.test.ts`, `tests/core/app-error.test.ts`, `tests/resilience/fuzz-chaos.test.ts`.
- **Residual risk:** Customer-owned work items can contain sensitive business data. Tenant-wide retention, deletion, export, and privacy controls need deployed backend policy.

## Code generation and handoff package

- **Threats:** malicious node names or token values entering generated text, oversized design snapshots, misleading generated snippets, accidental secret inclusion in handoff package diagnostics.
- **Current controls:** Figma snapshot normalization, bounded bridge payloads, design AST tests, component-map approval states, generated handoff artifact redaction for token-shaped values, redacted handoff/design-spec writes, generated artifact governance.
- **Automated evidence:** `tests/code-generation/design-ast.test.ts`, `tests/code-generation/code-generation.test.ts` (`redacts secret-shaped values and escapes unsafe attribute text in generated snippets`), `tests/app/plugin-bridge-validation.test.ts`, `tests/task-management/task-management-provider-writes.test.ts`, `tests/code-generation/competitive-handoff-features.test.ts`, `tests/meta/source-test-obligations.test.ts`.
- **Residual risk:** Generated code remains a handoff artifact, not an automatically committed production change. Repository mutation, pull-request creation, and secret-bearing code review require backend and source-control policy.

## Sync outbox and provider writes

- **Threats:** replay or repeated write, forged local outbox payload, credential or token leak in failed diagnostics, write capability overclaim, provider permission mismatch.
- **Current controls:** Local resilient outbox with idempotency keys, retry/discard UI, redacted payload summaries, capability-specific write ports, provider capability evidence, permission diagnostics.
- **Automated evidence:** `tests/task-management/outbox-application.test.ts`, `tests/task-management/outbox-domain.test.ts`, `tests/ui/workflow-shell.test.tsx`, `tests/platform/provider-capability-evidence.test.ts`, `tests/settings-management/connection-diagnostics.test.ts`.
- **Residual risk:** Plugin-local idempotency is not tenant-wide abuse prevention. Rate limits, safe write probes, org policy, anomaly detection, and centralized audit require backend deployment.

## Visual QA and staging preview

- **Threats:** unsafe provider URL, unsafe staging URL, iframe/CSP mismatch, visual mismatch logged to wrong task, oversized visual diff data.
- **Current controls:** Staging URL value object, trusted URL policy, CSP/iframe diagnostics, bounded bridge messages for visual diff data, task-target naming before mismatch logging.
- **Automated evidence:** `tests/visual-qa/domain-value-objects.test.ts`, `tests/e2e/security-dast.e2e.ts`, `tests/app/plugin-bridge-validation.test.ts`, `tests/ui/panels.test.tsx`, `tests/visual-qa/visual-qa.test.ts`.
- **Residual risk:** Real customer staging environments need manifest domains, frame-ancestor policy, and manual Figma runtime proof before pilot claims.

## Provider adapters and source control

- **Threats:** malicious provider payload, schema-valid hostile links, unscoped provider-returned links, content-type drift, GraphQL token leak, rate-limit/auth failure confusion, unsupported provider capability overclaim.
- **Current controls:** REST/GraphQL schema decoding, content-type checks, payload caps, redacted provider errors, provider drift warnings, provider capability evidence model, source-control read models, and non-empty provider-host allowlists before provider-returned links can be surfaced.
- **Automated evidence:** `tests/provider-contracts/effect-provider-adapters.test.ts`, `tests/provider-contracts/effect-linear-graphql.test.ts`, `tests/platform/provider-drift-checks.test.ts`, `tests/platform/provider-capability-evidence.test.ts`, `tests/provider-adapters/provider-rollout.test.ts`, `tests/provider-contracts/provider-content-trust-rollout.test.ts`.
- **Residual risk:** Public canaries do not prove tenant scopes, writes, enterprise hosts, or customer permission models. Credentialed provider sandbox evidence remains required for tier promotion.

## Plugin bridge and Figma runtime

- **Threats:** forged plugin bridge message, prototype-pollution payload, extra fields, oversized payload, unsafe target URL, corrupt plugin data, runtime syntax incompatibility.
- **Current controls:** Explicit message schemas, prototype-pollution rejection, payload caps, safe error envelopes, Figma runtime preflight, ES target checks, manual runtime evidence ledger.
- **Automated evidence:** `tests/app/plugin-bridge-validation.test.ts`, `tests/core/plugin-bridge.test.ts`, `tests/app/figma-runtime-readiness.test.ts`, `tests/app/figma-import-preflight.test.ts`, `tests/meta/figma-runtime-release-evidence.test.ts`.
- **Residual risk:** Automated tests cannot prove real Web/published Figma import, real Dev Mode codegen callback behavior, or plugin-data/relaunch in a customer file. Those remain manual release blockers.

## Backend scaffold boundary

- **Threats:** spoofed backend webhook, backend route overclaim, payload too large, missing tenant isolation, logging sensitive data, unauthenticated plugin/backend call.
- **Current controls:** Backend contract schemas, bearer-token checks for scaffolded routes, payload-size rejection, redacted observability, webhook intake contract validation, backend capability truthfulness docs.
- **Automated evidence:** `tests/api/backend-production-hardening.test.ts`, `tests/contracts/backend-transport-contracts.test.ts`, `tests/integration/plugin-backend-api.integration.test.ts`, `tests/integration/plugin-backend-transport.integration.test.ts`, `tests/api/backend-transport-router.test.ts`.
- **Residual risk:** The backend scaffold is not a deployed enterprise security boundary. OAuth custody, provider webhook signature verification, tenant RBAC, centralized audit, queues, retention, and production HA require backend implementation and deployment evidence.

## Abuse Case Register

| Abuse case | Mitigation | Verification lane |
| --- | --- | --- |
| forged plugin bridge message | Reject unknown message types, wrong field types, prototype-pollution keys, extra hostile fields, and unsafe target URLs before handlers run. | `pnpm test:runtime`; `tests/app/plugin-bridge-validation.test.ts` |
| malicious provider payload | Decode DTOs, sanitize rich text, reject unsafe links, cap payloads, and map errors through redacted AppError/provider errors. | `pnpm test:providers`; `tests/provider-contracts/effect-provider-adapters.test.ts`; `tests/security/owasp-hardening.test.ts` |
| unsafe provider URL | Enforce trusted URL/base URL policy for provider configuration, provider-returned links, staging URLs, and Dev Resources. | `pnpm test:providers`; `tests/core/provider-endpoint-trust.test.ts`; `tests/core/security.test.ts` |
| oversized payload | Cap bridge payloads, provider responses, rich text, local plugin data, outbox entries, and backend request bodies. | `pnpm test:runtime`; `pnpm test:backend`; `tests/app/plugin-bridge-validation.test.ts`; `tests/api/backend-production-hardening.test.ts` |
| credential or token leak | Redact tokens, credentials, signed URLs, provider errors, outbox diagnostics, audit entries, and backend observability. | `pnpm test:governance`; `tests/core/app-error.test.ts`; `tests/task-management/outbox-application.test.ts`; `tests/security/owasp-hardening.test.ts` |
| replay or repeated write | Use local idempotency keys, explicit retry/discard UI, capability-specific write ports, and backend-required tenant abuse controls. | `pnpm test:governance`; `tests/task-management/outbox-application.test.ts`; `tests/ui/workflow-shell.test.tsx` |
| manifest-domain mismatch | Surface manifest-domain diagnostics and keep enterprise domains customer-specific for external pilots. | `pnpm test:runtime`; `tests/app/figma-runtime-readiness.test.ts`; `tests/settings-management/connection-diagnostics.test.ts` |
| spoofed backend webhook | Keep webhook handling scaffolded until provider-specific signature verification, tenant routing, and replay protection are implemented. | `pnpm test:backend`; `tests/contracts/backend-transport-contracts.test.ts`; future provider-native webhook verifier tests |

## Pilot Signoff Rule

Enterprise pilot signoff requires this threat model plus green local evidence for `pnpm test:governance`, `pnpm test:runtime`, `pnpm test:providers`, and any backend lane being claimed. Manual Figma runtime rows and credentialed provider sandbox evidence remain blockers for release or provider-tier claims when their rows are pending.
