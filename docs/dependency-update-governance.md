# Dependency Update Governance

FigOps treats dependency changes as code changes. A package update must have the same evidence shape as feature work: review the documented change, write or identify the red test that proves the need or migration risk, update the dependency, then run the right verification lanes.

## Deterministic Local Audit

Run `pnpm dependency:check` before package or lockfile changes. The default mode is offline and deterministic:

- verifies every workspace package manifest dependency spec is either an exact external version or an internal `workspace:*` dependency
- verifies `pnpm-lock.yaml` exists and its importers match the current workspace manifest dependency specifiers
- verifies `pnpm dlx` tools in package scripts use exact versions
- reports local policy failures without querying registries
- emits Markdown for review or JSON with `--json`
- runs in `verify:full`

Exact pins keep the update decision explicit. They also make pnpm lockfile changes easier to review because a package only moves when we intentionally move it.

## Lockfile Provenance

`pnpm dependency:check` records lockfile provenance for `pnpm-lock.yaml`: path,
SHA-256, timestamp, status, and any importer findings. A synchronized lockfile
means every discovered workspace `package.json` has a matching lockfile importer
and every dependency specifier in the manifest matches the importer specifier.

This local check is not a replacement for `pnpm install --frozen-lockfile`.
Frozen install remains the package-manager authority and should be used in CI or
release gates because pnpm fails when the lockfile is out of sync with the
manifest. The local audit exists to make lockfile provenance visible in
dependency review and to catch obvious drift before broader verification.

## Exact Pin Policy

External dependencies in every workspace `package.json` must use exact versions such as `1.2.3`. Do not use `^`, `~`, `latest`, broad semver ranges, Git URLs, or implicit dist-tags for production verification. Internal workspace package dependencies may use `workspace:*` only when the target package is present in the current workspace.

## Workspace Manifest Audit

`pnpm dependency:check` runs `node scripts/check-dependency-updates.mjs --workspace`. The audit discovers package manifests from `pnpm-workspace.yaml`, including the root plugin package, `apps/*`, and `packages/*`.

The workspace audit reports:

- each discovered package name and `package.json` path
- total dependency count per package
- exact-pin findings with package path and dependency type
- internal workspace dependencies that are allowed because the target package exists
- script pin findings for package scripts that launch external tools

This keeps backend/API package scripts and shared-contract package manifests under the same dependency discipline as the plugin root.

## pnpm dlx Tool Pin Policy

Workspace package scripts may use `pnpm dlx` for explicit-on-use tooling such as Cloudflare Wrangler, but the tool spec must be exact, for example `pnpm dlx wrangler@4.98.0 dev`.

Do not use `pnpm dlx wrangler@latest`, unversioned `pnpm dlx wrangler`, or broad ranges. A `pnpm dlx` tool changes executable code outside the lockfile in a way that can affect backend deployment, local dev, and release evidence, so its version must be reviewable.

## Live Update Discovery

Use `node scripts/check-dependency-updates.mjs --live` when you intentionally want registry-backed update discovery. This mode may require network access and should be run during dependency review, release preparation, or security maintenance, not during every inner-loop test.

For deterministic tests and review fixtures, use:

```bash
node scripts/check-dependency-updates.mjs --outdated-file path/to/outdated.json --json
```

The fixture format mirrors `pnpm outdated --format json`: package keys with `current`, `wanted`, `latest`, and `dependencyType`.

## Breaking-Change Review

Major updates are treated as breaking until proven otherwise. Before changing the lockfile:

- read the migration guide, release notes, and relevant docs
- identify removed APIs, behavior changes, runtime requirements, config changes, and type-level changes
- write a red regression test for the migration risk
- update code and dependency together
- run the candidate's recommended lanes plus `verify:full` before release

Examples: React, TypeScript, Vite, Effect, TanStack, Playwright, Orval, and provider SDK/tooling major updates.

## Documented Feature Review

Minor updates can contain useful new APIs, but new APIs should not enter production just because they exist. First map the feature to a FigOps need:

- provider reliability
- UI responsiveness or accessibility
- Cloudflare backend hardening
- type-safety or generated-contract drift reduction
- test harness simplification
- security or supply-chain visibility

If the feature is useful, write a small red experiment test, keep the implementation narrow, and record the adoption decision in the relevant docs or checklist.

## TDD Adoption Decision

Every dependency candidate should end in one of three states:

- **Tested migration:** breaking or compatibility behavior is covered by a regression test.
- **Tested feature adoption:** new package capability has a focused experiment or production test proving value.
- **Deferred:** no immediate value, too much risk, or requires backend/customer sandbox/manual release evidence.

Do not update packages only to chase freshness. Update when security, compatibility, product value, or maintenance cost makes the change worth the evidence.

## Required Gates

All dependency updates start with:

- `pnpm dependency:check`
- `pnpm typecheck`
- `pnpm lint`
- `pnpm test:governance`

Then run the targeted lanes from the audit output. Common mappings:

- UI/runtime dependencies: `pnpm test`, `pnpm test:e2e`, `pnpm test:visual-regression`, `pnpm build`
- provider/contract dependencies: `pnpm test:providers`, `pnpm test:contracts`, `pnpm test:integration`
- compiler/type dependencies: `pnpm typecheck:diagnostics:all`
- tooling/security dependencies: `pnpm analyze:knip`, `pnpm security:osv`

Release candidates still need `pnpm verify:full`.

## 24-Hour Rule

For non-security dependency upgrades, keep the existing 24-hour rule: avoid adopting a brand-new release immediately unless there is a concrete reason. Security fixes, customer-blocking compatibility fixes, and urgent provider/runtime fixes can override this, but the override should be explicit in the review notes.

## Source References

- pnpm supply-chain security: https://pnpm.io/supply-chain-security
- Semantic Versioning: https://semver.org/
- npm package specifiers: https://docs.npmjs.com/cli/v10/configuring-npm/package-json
- TypeScript release notes: https://devblogs.microsoft.com/typescript/
- React release notes: https://react.dev/blog
- TanStack Query docs: https://tanstack.com/query/latest/docs/framework/react/overview
- Effect docs: https://effect.website/docs
- Vite docs: https://vite.dev/guide/
- Vitest docs: https://vitest.dev/guide/
- Playwright release notes: https://playwright.dev/docs/release-notes
- Orval docs: https://orval.dev/
