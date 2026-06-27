# Release Readiness Claim Matrix

This matrix is the BP-008 gate that prevents automated green checks from becoming unsupported release or pilot claims. Green automated tests are necessary but not sufficient. Release readiness also needs manual Figma Desktop/Web import, credentialed provider sandbox evidence when provider support is claimed, package artifact provenance, known limitations, and explicit deferrals.

Source obligation: satisfied from checked-in release and runtime evidence for this governance increment. Primary local sources reviewed: `docs/release-evidence-ledger.md`, `docs/figma-runtime-release-evidence.md`, `docs/manual-figma-runtime-verification.md`, `docs/provider-live-testing.md`, `docs/release-provider-scope.md`, `docs/backend-boundary-capability-matrix.md`, `docs/product-activation-pilot-success.md`, `docs/deferred-testing-roadmap.md`, `scripts/write-release-evidence.mjs`, `tests/meta/figma-runtime-release-evidence.test.ts`, `tests/docs/manual-figma-runtime-verification.test.ts`, and `tests/platform/provider-capability-evidence.test.ts`.

`releaseEvidenceStatus` values from live-provider scripts must be interpreted as evidence state, not product support. A blocked or deferred sandbox lane can be acceptable only when the release claim excludes credentialed provider support for that provider/capability.

## Status Vocabulary

- **claim-allowed:** Current evidence supports the claim exactly as scoped.
- **claim-blocked:** The claim must not be made until missing required evidence is recorded.
- **claim-deferred:** The claim is outside the current release scope and must stay out of release copy.
- **evidence-required:** The claim may be possible, but release evidence is incomplete or not current enough.

## Claim Matrix

| Claim | Current status | Required evidence | Current evidence | Missing or deferred evidence | Allowed wording |
| --- | --- | --- | --- | --- | --- |
| Local development demo | evidence-required | `pnpm build`, `pnpm figma:preflight`, `pnpm test:runtime`, Desktop manual import, selected-node codegen, saved-settings reopen, Desktop workflow chrome zero-state behavior in real Figma Desktop through `workflow-chrome-desktop-zero-state`, package artifact provenance, and exact-package freshness | `reports/release-results.json`, `reports/release-evidence.md`, `docs/figma-runtime-release-evidence.md`, `docs/manual-figma-runtime-verification.md`, `docs/release-evidence-ledger.md`, `scripts/write-release-evidence.mjs` artifact hash/size/timestamp support, `pnpm release:evidence:artifacts`, scoped command evidence has been refreshed for `test:runtime`, `build`, and `figma:preflight`, and current-package Desktop import, selected-node codegen, and clientStorage reopen evidence are recorded; local-development-demo executable claim assertion is stale | Current package artifact provenance and `reports/release-results.json` command evidence are fresh, but older Desktop manual rows are stale relative to current artifacts. manual Desktop evidence must be rerun after current artifact timestamps before this scoped claim becomes claim-allowed again. Web/published import remains separate. `workflow-chrome-zero-state` remains pending for Desktop/Web release claims. | "Local Figma Desktop development demo requires fresh manual evidence against the current package before it can be claimed." |
| Internal design-system pilot | evidence-required | Local demo evidence, manual Figma Desktop/Web import for target environment, known limitations review, designer walkthrough review, package artifact provenance, provider exclusions, setup diagnostics, and support-safe troubleshooting | `docs/product-activation-pilot-success.md`, `docs/designer-hci-knowledge-base.md`, `docs/workflows/workflow-audit-report.md`, `docs/figma-runtime-release-evidence.md`, `docs/provider-live-testing.md`, `docs/release-provider-scope.md`, `docs/release-evidence-ledger.md`, `pnpm release:evidence:artifacts` | Web/published import, Dev Mode codegen, plugin-data/relaunch, workflow chrome zero-state behavior in real Figma, designer walkthrough notes, and target-provider exclusions must be reviewed. | "Pilot candidate only after the target runtime and provider scope are explicitly evidenced." |
| Enterprise provider pilot | claim-blocked | Credentialed provider sandbox or customer-owned demo evidence, provider capability evidence, manifest-domain allowlist, provider exclusions, known limitations, package artifact provenance, and runtime manual evidence | `docs/provider-live-testing.md`, `docs/release-provider-scope.md`, `docs/platform-readiness.md`, `docs/provider-adapter-rollout.md`, `docs/figma-runtime-release-evidence.md` | Credentialed provider sandbox is pending for claimed customer providers; public canaries do not prove tenant permissions, writes, or enterprise hosts. | "Enterprise provider support cannot be claimed until sandbox/customer evidence exists for that provider and capability." |
| Public Figma Community release | claim-blocked | Current package artifact provenance, `dist/manifest.json`, `dist/plugin.js`, `dist/ui.html`, Web/published import, Dev Mode codegen, plugin-data/relaunch, workflow chrome zero-state behavior in real Figma, known limitations, designer walkthrough review, dependency/security release checks, provider exclusions, and release evidence ledger | `docs/figma-runtime-release-evidence.md`, `docs/designer-hci-knowledge-base.md`, `docs/workflows/workflow-audit-report.md`, `docs/release-provider-scope.md`, `docs/release-evidence-ledger.md`, `docs/deferred-testing-roadmap.md`, `docs/test-evidence-registry.md`, `pnpm release:evidence:artifacts` | Web/published import, real Dev Mode codegen, plugin-data/relaunch, workflow chrome zero-state behavior in Figma Desktop/Web, and designer walkthrough notes are pending. | "Do not call the plugin public-release ready while required runtime rows are pending." |
| Backend-enabled enterprise release | claim-deferred | Deployed Worker smoke, Cloudflare binding evidence, OAuth custody, provider-native webhook signatures, scheduled sync, shared tenant state, centralized audit, tenant policy, HA/SLA, package artifact provenance, and runtime release evidence | `docs/backend-boundary-capability-matrix.md`, `docs/deep-native-with-backend.md`, `docs/release-evidence-ledger.md` | Backend scaffold/API exists, but deployed backend proof is missing. Do not claim deployed backend support. | "Backend scaffold exists; backend-enabled enterprise release is deferred until deployment and tenant evidence exist." |

## Package Artifact Provenance

Release evidence must record artifact hash, artifact size, and artifact timestamp for:

- `dist/manifest.json`
- `dist/plugin.js`
- `dist/ui.html`

`scripts/write-release-evidence.mjs` records package artifact provenance in the generated ledger. Missing artifacts are evidence, not a pass: they should block release readiness for any claim that depends on a packaged Figma import.

Current package artifact provenance is recorded through the strict artifact gate:
`pnpm release:evidence:artifacts`. Regenerate it after every build and before
sharing a demo or release candidate.

For release reviews, use `--assert-claim` on `scripts/write-release-evidence.mjs`
to make the claim fail when required commands are still planned, package
artifacts are missing, or scoped manual evidence is pending. Example:

```bash
node scripts/write-release-evidence.mjs --record-results reports/release-results.json --manual-results reports/manual-runtime-results.json --evidence-root . --require-artifacts --assert-claim local-development-demo --json
```

Executable claim IDs:

- `local-development-demo`
- `internal-design-system-pilot`
- `enterprise-provider-pilot`
- `public-figma-community-release`
- `backend-enabled-enterprise-release`

Additional executable gate inputs:

- `security:osv` is required for `public-figma-community-release`.
- `known-limitations-review` is required for internal pilot, public release, enterprise provider pilot, and backend-enabled enterprise release claims.
- `provider-scope-review` is required for internal pilot, public release, and enterprise provider pilot claims.
- `designer-walkthrough-review` is required for internal pilot and public release claims.
- `setup-diagnostics-review` and `support-safe-troubleshooting-review` are required for `internal-design-system-pilot`.
- `manifest-domain-review` is required for `enterprise-provider-pilot`.
- `backend-tenant-security-review` and `backend-ha-sla-review` are required for `backend-enabled-enterprise-release`.

`--manual-results` may also point directly at
`docs/figma-runtime-release-evidence.md`, but the local demo release assertion
requires `workflow-chrome-desktop-zero-state` or stronger Desktop/Web workflow
chrome evidence. The broader `workflow-chrome-zero-state` row remains pending for
Desktop/Web release claims. `reports/release-results.json` records command
evidence for the scoped `local-development-demo` assertion, but exact-package
freshness now requires `build` and `figma:preflight` command evidence plus manual
Desktop evidence to be newer than the current package artifacts. Scoped command
evidence has been refreshed; the current local demo assertion is stale until
manual Desktop evidence is rerun after current artifact timestamps. This keeps
claim wording tied to current command, artifact, and manual runtime evidence
instead of checklist intent.
Reviewer rule: build and figma:preflight command evidence must not predate the newest release artifact.

## Runtime And Provider Release Blockers

The following runtime rows from `docs/figma-runtime-release-evidence.md` remain blockers for public release claims:

- Web/published import
- Dev Mode codegen
- plugin-data/relaunch
- workflow chrome zero-state behavior in real Figma Desktop/Web

The following provider conditions remain blockers for enterprise provider claims:

- Credentialed provider sandbox or customer-owned demo evidence for each claimed provider/capability.
- Provider exclusions for cataloged providers that are not part of the release scope, governed by `docs/release-provider-scope.md`.
- Manifest domain review for enterprise/self-managed hosts.
- Clear setup diagnostics and known limitations for unsupported or shallow provider capabilities.

## Known Limitations Carry-Forward

Release notes, pilot docs, and support instructions must carry known limitations from `docs/figma-runtime-release-evidence.md`, `docs/deferred-testing-roadmap.md`, `docs/provider-live-testing.md`, and `docs/backend-boundary-capability-matrix.md`.

Do not use green local tests to imply:

- Figma Web/published behavior.
- Real Dev Mode codegen behavior.
- Tenant-specific provider permissions or writes.
- Enterprise/self-managed provider host support without manifest-domain evidence.
- Deployed backend support.
- Background sync, webhooks, OAuth custody, centralized audit, shared tenant state, or HA/SLA.
