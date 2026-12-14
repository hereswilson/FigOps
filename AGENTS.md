# FigOps Agent Instructions

## Source Docs Before Editing

Figma plugins, provider APIs, Cloudflare Workers, security guidance, and test/tool ecosystems change. Check primary docs or checked-in evidence before editing platform-dependent behavior.

FigOps depends on fast-moving external platforms. Before changing code that relies on an external API, runtime, standard, or tool, read the strongest relevant primary docs or checked-in evidence first. Do not rely on memory for these areas:

- Figma plugin runtime, manifest, Dev Mode codegen, plugin data, relaunch buttons, `figma.clientStorage`, network access, or iframe behavior: read Figma developer docs and the local runtime investigation docs.
- Azure DevOps, Azure DevOps Server, Jira, GitHub, GitLab, Bitbucket, Linear, Asana, monday, Trello, ClickUp, Notion, Wrike, Basecamp, Zenhub, Shortcut, Height, YouTrack, Productboard, Aha!, ServiceNow, Jira Align, Rally, Targetprocess, Microsoft Planner/Project, Airtable, Smartsheet, Coda, or Confluence adapters: read the provider API docs or checked-in OpenAPI/GraphQL/sample evidence before changing request shape, auth, pagination, DTO decoding, capability flags, or rollout claims.
- Cloudflare Worker backend, D1, KV, R2, CORS, auth, rate limiting, OAuth, sessions, or backend deployment behavior: read Cloudflare docs and `docs/deep-native-with-backend.md`.
- Security, privacy, secrets, rich text, URL trust, provider payload validation, plugin bridge validation, or diagnostics: read the relevant OWASP docs and `docs/security-owasp-coverage.md`.
- Accessibility, designer workflow, product wording, or UI interaction patterns: read `docs/designer-hci-knowledge-base.md` and applicable Figma/WCAG guidance.
- Testing, governance, performance, provider live tests, release evidence, dependency security, React Doctor, Orval, Effect, TanStack, Playwright, Vitest, dependency-cruiser, OSV, Socket, or pnpm supply-chain behavior: read the relevant tool docs and checked-in governance docs before changing behavior.

For pure roadmap, checklist, or TODO edits, this rule can be satisfied by checking the relevant checked-in docs and clearly marking anything that still needs external/source review.

## Product Reality

FigOps is a Figma plugin plus a Cloudflare Worker-style backend scaffold. The plugin must keep working without a backend for local/current-file workflows. The backend scaffold exists, but backend capabilities are activated only when their ports, routes, storage bindings, tenant isolation, tests, docs, and deployment evidence exist.

Do not write or imply that "there is no backend." Use precise language:

- Backend scaffold/API exists.
- OAuth custody, webhooks, scheduled sync, shared tenant state, centralized audit, shared diagnostics, permission auditing, safe write probes, and production HA remain capability-specific backend work until implemented and evidenced.

## Architecture Rules

- Use the **Engineering Value Gate** before adding or keeping complexity: does it make the product easier to use, reduce real risk, deepen provider implementation, make future change cheaper, or remove ambiguity for engineers?
- Use the vertical-slice modular monolith under `src/modules`.
- Keep each slice's Clean Architecture boundary intact: `Domain`, `Application`, `Infrastructure`, `UI`, `PublicAPI`.
- Domain stays pure and owns business rules, value objects, ports, and invariants.
- Application owns use cases, CQRS handlers, orchestration, typed errors, and port coordination.
- Infrastructure owns Figma APIs, provider HTTP/GraphQL clients, generated DTOs, storage, cache, and concrete adapter details.
- UI owns React components and TanStack Query/Form/Table/Virtual/Pacer usage. UI dispatches commands/queries; it must not own business rules.
- PublicAPI owns serializable commands, queries, events, and DTO contracts. Cross-slice communication goes through PublicAPI plus the mediator.
- App composition may wire layers together. Production code should not import broad module root barrels as a convenience path.
- `src/core` is a shared kernel, not a dumping ground. Move code there only after repeated equivalent logic appears 3-4 times and the extraction has focused tests.

## TDD And TODO Rules

- Work red, green, refactor.
- Add or activate a focused failing test before implementing new behavior.
- Convert `it.todo(...)` only when actively implementing that provider/backend capability.
- Keep backend-only todo tests until the relevant backend capability is being implemented.
- Keep manual Figma/runtime/provider credential TODOs open until they are actually verified in Figma or against real/sandbox credentials.
- Do not mark roadmap/checklist items complete just because the idea is documented. Mark them complete when there is test, governance, manual-verification, or release evidence.

## Provider Honesty

- Catalog/platform capability and implemented adapter capability are separate.
- Do not claim provider support without official docs/sample evidence, adapter fixture tests, URL/header assertions, DTO decoding tests, domain mapping, registration, capability flags, and setup diagnostics.
- Unsupported or shallow providers must fail clearly instead of pretending to support comments, branches, PRs, custom fields, handoff status, or design-spec writes.
- Self-managed/enterprise provider hosts require manifest-domain strategy. The default external pilot strategy is customer-specific manifests with explicit enterprise domains; broad/wildcard domains are for controlled internal pilots only.

## Security And Privacy

- Never leak PATs, tokens, provider secrets, raw provider payloads, stack traces, or credentialed URLs into UI, diagnostics, logs, copied text, tests, or docs.
- Use existing redaction, AppError, trusted URL, payload-size, content-type, and rich-text sanitization helpers.
- Treat provider responses as untrusted. Validate schemas, content type, host trust, redirect behavior, and size limits.
- Figma network access is manifest-gated. Settings can store provider URLs, but they cannot update `networkAccess.allowedDomains` after import.

## Verification Lanes

Run the smallest focused lane first, then the broader lane implied by the change:

- General source behavior: `pnpm test`
- Type/public contracts: `pnpm typecheck`
- Architecture/dependency boundaries: `pnpm lint`
- Backend/API/contracts: `pnpm test:backend`
- Provider adapters/catalog/diagnostics: `pnpm test:providers`
- Governance/docs/checklists/source obligations: `pnpm test:governance`
- Figma runtime/manifest/plugin bridge: `pnpm test:runtime` and `pnpm figma:preflight`
- UI behavior: focused `tests/ui/...`, then `pnpm test:e2e` when browser behavior matters
- Hot paths/cache/p95/p99: `pnpm test:performance`
- Coverage-sensitive changes: `pnpm test:coverage`
- Dependency hygiene: `pnpm analyze:knip`, `pnpm security:osv`, and Socket only when `SOCKET_SCAN_ENABLED=1` plus token are configured
- Packaging: `pnpm build`

When a smart lane selector or governance test names a lane, honor it.

## Agent Workflow

- Do not revert unrelated user or agent changes.
- Use `rg` for search.
- Use `apply_patch` for manual edits.
- Use subagents only when work is explicitly delegated or clearly authorized, and give each subagent disjoint ownership.
- Keep provider/backend/UI/security/performance changes small enough to verify.
- Final summaries must include changed areas, tests run, remaining TODOs, and any manual/backend/provider evidence still required.

## Project orientation

Start with [README.md](README.md) for the plugin and [VISION.md](VISION.md)
for the longer-term design handoff workflow. [PLAN.md](PLAN.md) points to
the [acceptance checklist](docs/plan-checklist.md), which owns delivery status.
