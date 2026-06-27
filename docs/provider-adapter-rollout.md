# Provider Adapter Rollout

Use this workflow when adding a new provider or expanding an existing provider's implemented capabilities. The goal is to keep TDD useful without turning the repo into a permanent wall of red tests.

## Verification Tiers

- `pnpm verify:fast`: TypeScript, architecture/ESLint, and provider-focused tests.
- `pnpm verify:providers`: provider adapter/catalog/UI readiness tests plus dependency-cruiser.
- `pnpm verify:full`: full local verification: typecheck, lint, full tests, coverage, performance, dependency checks, Knip, React Doctor, build, and optional OSV wrapper.
- `pnpm verify:ci`: currently aliases `verify:full`; it can become stricter once CI installs OSV Scanner and provider secrets are managed.

## Provider TDD Loop

1. Keep the provider listed in `tests/provider-adapters/provider-rollout-specs.ts`.
2. Confirm official API endpoint docs for the active provider and update `src/core/platform/ProviderApiSamples.ts`.
3. Replace that provider's `it.todo(...)` with active failing tests using documented DTO fixtures.
4. Implement the adapter in the provider's Infrastructure layer.
5. Register it in the matching app registry setup, such as `src/app/TaskProviderRegistrySetup.ts` or `src/app/DocumentationProviderRegistrySetup.ts`.
6. Add or update `src/core/platform/ProviderCapabilityEvidence.ts` so the implemented capability records its adapter, fixture, setup, API sample, diagnostic, live-evidence mode, release-evidence status, and whether the implementation is native or comment-backed.
7. Flip only the matching `implementedCapabilities` in `src/core/platform/TrackerProviderKind.ts`.
8. Update `docs/platform-readiness.md`, `docs/plan-checklist.md`, and relevant setup notes.
9. Run `pnpm verify:providers`, then `pnpm verify:full`.

## Required Fixture Cases

Issue-tracker adapters need these fixture cases before activation:

- `success`
- `empty-result`
- `pagination`
- `auth-failure`
- `rate-limit`

Provider sample profiles are a pre-fixture guardrail. `pnpm test:provider-samples` asserts that every cataloged external provider has official docs, at least one sample request for each implemented role, placeholder-safe paths, and an explicit live-test mode. Treat these profiles as the intake checklist before copying sample DTOs into contract tests.

Live provider tests should stay outside the default verification lane. Public read-only smoke tests are appropriate when a provider has a safe unauthenticated public surface, but the harness must label what that proves. GitHub and GitLab provide full issue/source-control read canaries. Bitbucket Cloud provides source-control read canaries. Jira Cloud and YouTrack Cloud provide public demo issue canaries. Confluence provides documentation/content canaries. Trello is metadata-only. Every tenant-bound permission, write, enterprise host, or customer-data workflow still needs a credentialed sandbox, customer-owned demo instance, or docs-derived fixture until a safe disposable tenant exists.

## Drift Guards

`pnpm test:provider-drift` exercises the provider drift checker without live network calls. The tests intentionally simulate moved docs, missing docs, auth failures, rate limits, server errors, malformed public-read JSON, network failures, and skipped non-public canaries. The checker returns a redacted report with counts for ok, warning, error, and skipped findings so a future CI job or backend can turn the report into annotations, Slack messages, email, or dashboard alerts.

The default verification lane should keep these checks deterministic. Live drift checks should be separate and opt-in:

- `test:provider-docs:live`: HEAD/GET official docs URLs and report moved or missing docs.
- `test:provider-live:public`: read-only public canaries with explicit coverage labels.
- `test:provider-live:sandbox`: credentialed sandbox canaries for ADO, Jira, and other tenant-bound providers.

Live write probes should stay out of plugin-only checks unless a disposable sandbox and cleanup strategy exist.

Documentation adapters need these fixture cases before activation:

- `publish-success`
- `update-existing`
- `auth-failure`
- `rate-limit`

## Current Future Adapter Batches

- No missing adapters for capabilities currently marked implemented.
- Deep-native expansion gaps still exist where `backendFreeTargetDepth` is ahead of `implementedDepth`. Keep those as todo specs until each provider has documented fixtures, adapter tests, and verified live/sandbox evidence.

Completed batches:

- `source-hosted-issues`: GitHub Issues, GitLab Issues, Bitbucket Cloud Issues, Zenhub issue reads.
- `task-tools-core`: monday.com, monday dev, Trello, ClickUp.
- `enterprise-task-systems`: YouTrack Cloud and YouTrack Server issue reads/search coverage/comment writes.
- `docs-workspace`: Notion and Coda issue reads, plus Notion, Coda, and Confluence documentation publishing.
- `lightweight-project`: Basecamp, Shortcut, and Height issue reads/comment writes, plus Wrike issue reads.
- `product-planning`: Productboard, Aha! Roadmaps, ServiceNow Agile, Jira Align, Rally, and Targetprocess issue reads.
- `microsoft-grid`: Microsoft Planner, Microsoft Project, Airtable, and Smartsheet issue reads, with Airtable/Smartsheet comment writes.

The provider rollout tests assert that every remaining cataloged capability gap has a rollout spec and a non-failing todo test. When there are no gaps for the selected rollout category, the todo-generating list is intentionally empty and the suite asserts that no future activation todos remain.
