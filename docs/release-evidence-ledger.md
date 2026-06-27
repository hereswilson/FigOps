# Release Evidence Ledger

Use this ledger format before pilot or release. The generated ledger records command,
timestamp, pass/fail, manual item, and deferred item evidence.

`pnpm release:evidence` is planned/dry by default. It prints the ledger without
running commands and without writing `reports/release-evidence.md`.

To record command results without rerunning expensive checks, provide a result
file:

```bash
node scripts/write-release-evidence.mjs --record-results reports/release-results.json --write
```

The result file must be an array or an object with a `commands` array. Each
command result is keyed by `script` and may include `status` or `exitCode`,
`timestamp`, `startedAt`, `completedAt`, and `notes`.
Duplicate command `script` rows are invalid release evidence because they make
the release result ambiguous.
Unknown command `script` rows are invalid release evidence because typoed or
unsupported gates must not be silently ignored.
Unsupported status values are invalid release evidence. String status values
must be one of `pass, passed, success, planned, pending, blocked, deferred, skipped, fail, failed, or failure`; numeric command exit codes are allowed for recorded command results.

Use `--execute --write` only during the real release gate when the required
commands should actually run.

Use `--execute --scripts script-a,script-b` for a scoped command evidence refresh
when a claim only needs specific command rows refreshed. For the local Desktop
demo package refresh, use `--scripts test:runtime,build,figma:preflight` so the
script does not run provider-live, E2E, backend, dependency, or scanner lanes
that are not required for that scoped claim.

Use `pnpm release:evidence:artifacts` or
`node scripts/write-release-evidence.mjs --require-artifacts` after `pnpm build`
to make artifact provenance a strict gate. That mode fails when any required
package artifact is missing, so missing `dist/manifest.json`, `dist/plugin.js`,
or `dist/ui.html` cannot be mistaken for release-ready evidence.

Use `--assert-claim` when a release review needs the script to fail instead of
only printing evidence. The supported claim IDs are:

- `local-development-demo`
- `internal-design-system-pilot`
- `public-figma-community-release`
- `enterprise-provider-pilot`
- `backend-enabled-enterprise-release`

For example:

```bash
node scripts/write-release-evidence.mjs --record-results reports/release-results.json --manual-results reports/manual-runtime-results.json --require-artifacts --assert-claim local-development-demo --json
```

Use `--evidence-root path/to/evidence` when manual evidence JSON contains local
references relative to a directory other than the current workspace. If omitted,
local manual evidence references are resolved from the current working
directory.

`--assert-claim local-development-demo` requires passed `build`,
`figma:preflight`, and `test:runtime` command evidence, present package
artifacts, and passed manual evidence for `desktop-import`,
`selected-node-codegen`, `clientstorage-reopen`, and
`workflow-chrome-desktop-zero-state`. Stronger passed evidence for
`workflow-chrome-zero-state` can also satisfy the Desktop workflow chrome
requirement. Planned command rows, missing package artifacts, stale package
artifacts, stale manual evidence, or pending manual rows fail the claim
assertion. `build` and `figma:preflight` command evidence must not predate the newest release artifact. Manual rows prove observations after source or package-input changes and manual rows prove observations after the exact package artifacts being reviewed, not before them.
The checked-in runtime ledger cannot satisfy local-development-demo by itself because local-development-demo needs separate recorded command evidence and manual evidence after the current artifact timestamps. The scoped command evidence is currently refreshed in `reports/release-results.json`; manual Desktop evidence still needs rerun against the current artifacts.
The checked-in runtime ledger has current-package Desktop manual rows for Desktop
import, selected-node codegen, clientStorage reopen, and Desktop workflow chrome.

`--manual-results` accepts either JSON evidence or the checked-in
`docs/figma-runtime-release-evidence.md` markdown ledger. JSON may be an array
or an object with a `manualEvidence` array. Each row should include `id`,
`status`, `evidence`, `timestamp`, and optionally `notes` when the row is used
for `--assert-claim`. Markdown extraction uses the runtime evidence table's Row
ID, Status, Evidence path/command or manual artifact, Manual required fields,
and Release-gate rule columns.

## Manual Evidence Template

Generate a reviewer-safe JSON template before a manual release review:

```bash
node scripts/write-release-evidence.mjs --manual-template --json > reports/manual-runtime-results.json
```

Fill the generated `manualEvidence` rows with real review results, then pass the
file back through `--manual-results`. Keep rows `pending` until the evidence is
actually observed. Passing evidence must use `status: pass`, an ISO timestamp, a
checked-in report or trusted HTTPS review artifact, and notes that include scope,
environment, deferrals, and reviewer context. Do not include secrets, provider
tokens, credentialed URLs, raw provider payloads, stack traces, or customer data.
The template includes row-specific required fields when a manual row needs extra
evidence. For example, `designer-walkthrough-review` includes activation
milestone, observed activation path status, value signal understood, expected
action, actual action, task completion, critical confusion, where am I, how did I get here, what do I click next, and what does this do fields.
All passed manual evidence rows are validated before the release ledger renders,
even when `--assert-claim` is not used. Missing evidence, missing timestamps,
missing review notes, missing row-specific review terms, invalid timestamps, and
untrusted artifact URLs are invalid release evidence.
Missing review notes are invalid because passed manual rows must name who reviewed
the evidence, what environment was checked, what scope was covered, and what was
deferred.
Duplicate manual evidence `id` rows are invalid release evidence because they
can hide conflicting reviewer outcomes.
Unknown manual evidence `id` rows are invalid release evidence because typoed or
unsupported review rows must not be silently ignored.
Unsupported status values are invalid release evidence. Manual evidence status
values must be one of `pass, passed, success, planned, pending, blocked, deferred, skipped, fail, failed, or failure`.
Manual evidence status values must be explicit strings. Numeric command exit
codes are allowed for command evidence only and must not be used as manual review
status.
Generated markdown uses single-line rendered fields after redaction. This prevents
markdown row injection and keeps reviewer-controlled values from creating forged markdown headings, rows, or bullets in the release ledger.

## Manual Evidence Freshness

When `--assert-claim` has a source root, passed manual evidence rows must be
newer than the newest package input. The stale manual evidence condition is
invalid because manual rows prove observations after source or package-input changes, not before
them. Re-run the relevant Figma runtime check, provider sandbox review,
designer walkthrough, or backend review when a newer source, manifest, package,
lockfile, config, or build-input change affects the claim being asserted.
For packaged Figma claims, required manual evidence must also be newer than the
newest release artifact. A manual Desktop import or workflow walkthrough that
predates `dist/ui.html`, `dist/plugin.js`, or `dist/manifest.json` proves an
older package, not the exact release candidate. The checker reports this as a
newest release artifact freshness blocker.

## Command Evidence

### Command Evidence Timestamps

All passed command evidence rows are validated before the release ledger renders,
even when `--assert-claim` is not used.

Passed required command rows must include a valid ISO timestamp in
`YYYY-MM-DDTHH:mm:ss.sssZ` form. `--assert-claim` treats missing, pending,
placeholder, date-only, or unparsable timestamps as invalid release evidence for
required command rows.
When a release claim assertion has a source root, passed command rows must also
be newer than the newest package input. The stale command evidence rule treats
old command rows as invalid because they prove the checks ran before a source,
package, manifest, or build-input change. The CLI uses `--source-root` when provided and otherwise defaults the
source root to `--artifact-root` for package evidence checks, so reviewers can
tie recorded command results to the exact release candidate being inspected.
For packaged Figma claims, package-artifact-dependent command rows must also be
newer than the newest release artifact. `build` and `figma:preflight` command
evidence must not predate the newest release artifact, because otherwise the
recorded command could refer to an older `dist` package than the one being
reviewed.
Reviewer rule: build and figma:preflight command evidence must not predate the newest release artifact.

| command | timestamp | pass/fail | notes |
| --- | --- | --- | --- |
| `pnpm typecheck` | pending | pending | Required before release. |
| `pnpm lint` | pending | pending | Required before release. |
| `pnpm test:governance` | pending | pending | Required before release. |
| `pnpm test:backend` | pending | pending | Required before backend-enabled release claims. |
| `pnpm test` | pending | pending | Required before release. |
| `pnpm test:runtime` | pending | pending | Required before release. |
| `pnpm test:e2e` | pending | pending | Required browser workflow smoke before release. |
| `pnpm dependency:check` | pending | pending | Required dependency pinning and update-review audit before release. |
| `pnpm security:osv` | pending | pending | Required dependency advisory scan before public release. |
| `pnpm build` | pending | pending | Required before packaged Figma import. |
| `pnpm figma:preflight` | pending | pending | Required before manual import. |
| `pnpm test:provider-live:public` | pending | pending | Read-only public provider canary; credentialed sandbox checks remain deferred until configured. |
| `node scripts/run-provider-live-tests.mjs sandbox --json` | pending | blocked until configured | Credentialed sandbox provider canary; blocked until sandbox config is supplied. |

## Artifact Provenance

`pnpm release:evidence` records package artifact provenance for the exact local release candidate. Missing artifacts remain pending evidence and must not be treated as release-ready. `--require-artifacts` turns that provenance check into a failing gate for package-dependent release claims.

direct claim evidence must also include artifact provenance rows for every
required package artifact. Claim evaluation treats missing artifact provenance rows
the same as missing files, so a caller cannot omit `dist/manifest.json`,
`dist/plugin.js`, or `dist/ui.html` provenance and still claim release readiness.
Present artifact rows must include a valid sha256, positive size bytes, and a
valid ISO timestamp. A `present` status without those fields is incomplete
provenance and must not be treated as release-ready evidence.
Generated artifact provenance also includes `freshnessStatus`,
`newestInputPath`, and `newestInputTimestamp` when package input files are
available. `freshnessStatus: stale` means a release package artifact is older
than the newest package input, so stale package artifacts must fail strict
artifact evidence until `pnpm build` refreshes `dist/manifest.json`,
`dist/plugin.js`, and `dist/ui.html`. Claim evaluation treats a reported stale
artifact as invalid release evidence and names the newest package input that made
the artifact stale.
Duplicate artifact provenance paths are invalid release evidence because they can
hide conflicting artifact status, hash, size, or timestamp values.
Unknown artifact provenance paths are invalid release evidence because only
`dist/manifest.json`, `dist/plugin.js`, and `dist/ui.html` are release package
artifacts. Unsupported artifact provenance status values are invalid release
evidence; artifact status values must be `present` or `missing`.

| artifact | status | sha256 | size bytes | timestamp | freshness | newest input | newest input timestamp |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `dist/manifest.json` | pending | pending | pending | pending | pending | pending | pending |
| `dist/plugin.js` | pending | pending | pending | pending | pending | pending | pending |
| `dist/ui.html` | pending | pending | pending | pending | pending | pending | pending |

## Manual Evidence

| manual item | timestamp | pass/fail | notes |
| --- | --- | --- | --- |
| Manual Figma Desktop import checklist | pending | pending | See `docs/manual-figma-runtime-verification.md`. |
| Provider sandbox/customer-owned demo review | pending | pending | Required only for supported live-provider claims. |

## Manual Evidence Status

Generated release evidence also carries structured manual evidence rows. These
rows let `--assert-claim` distinguish a required-but-listed manual item from a
passed scoped evidence artifact.

| id | status | timestamp | evidence | notes |
| --- | --- | --- | --- | --- |
| desktop-import | pending | pending | pending | Required for local-development-demo. |
| selected-node-codegen | pending | pending | pending | Required for local-development-demo. |
| clientstorage-reopen | pending | pending | pending | Required for local-development-demo. |
| web-published-import | pending | pending | pending | Required for public-figma-community-release. |
| dev-mode-codegen | pending | pending | pending | Required for public-figma-community-release. |
| plugin-data-relaunch | pending | pending | pending | Required for public-figma-community-release. |
| workflow-chrome-desktop-zero-state | pending | pending | pending | Required for local-development-demo. |
| workflow-chrome-zero-state | pending | pending | pending | Required for internal-design-system-pilot and public-figma-community-release. |
| provider-sandbox-review | pending | pending | pending | Required for enterprise-provider-pilot. |
| known-limitations-review | pending | pending | pending | Required for internal-design-system-pilot, public-figma-community-release, enterprise-provider-pilot, and backend-enabled-enterprise-release. |
| provider-scope-review | pending | pending | pending | Required for internal-design-system-pilot, public-figma-community-release, and enterprise-provider-pilot. |
| designer-walkthrough-review | pending | pending | pending | Required for internal-design-system-pilot and public-figma-community-release. |
| setup-diagnostics-review | pending | pending | pending | Required for internal-design-system-pilot. |
| support-safe-troubleshooting-review | pending | pending | pending | Required for internal-design-system-pilot. |
| manifest-domain-review | pending | pending | pending | Required for enterprise-provider-pilot. |
| deployed-backend-smoke | pending | pending | pending | Required for backend-enabled-enterprise-release. |
| backend-tenant-security-review | pending | pending | pending | Required for backend-enabled-enterprise-release. |
| backend-ha-sla-review | pending | pending | pending | Required for backend-enabled-enterprise-release. |

## Manual Review Pass Criteria

Every required manual review row must include `status: pass`, `timestamp`,
`evidence`, and useful `notes` before `--assert-claim` can treat it as release
evidence. The evidence artifact should name a checked-in report, release note,
manual verification record, provider sandbox record, or external review artifact
that can be inspected later. Manual evidence must not contain secrets, PATs,
tokens, credentialed URLs, raw provider payloads, stack traces, or customer data.
Each artifact should include reviewer/date, claim scope, environment, unresolved
findings, and explicit deferrals.

If a row uses local evidence references such as `docs/...`, `reports/...`,
`tests/...`, `src/...`, `apps/...`, `packages/...`, `scripts/...`, or `dist/...`,
those references must resolve before the ledger renders and stay inside the evidence root.
Local evidence references must resolve to regular files, not directories.
External review artifact URLs are allowed when the reviewer can
inspect them, but local path claims must not point at missing files or escape the
reviewed evidence directory.

External review artifact URLs must use HTTPS and must not be private-network,
plain HTTP, `file:`, `data:`, `javascript:`, or credentialed URLs. Unsafe
artifact URLs block the claim instead of being treated as release evidence.

### provider-sandbox-review

Pass only when the claimed provider and capability have credentialed sandbox or
customer-owned demo evidence. The evidence artifact must identify provider,
host type, capability checked, read/write scope, permission result, manifest
domain status, and any unsupported operations.

### known-limitations-review

Pass only when release notes, pilot instructions, support guidance, and claim
wording carry forward current limitations from runtime evidence, provider scope,
backend boundary status, security notes, and deferred testing docs.

### provider-scope-review

Pass only when cataloged providers, release-supported providers, excluded
providers, live evidence mode, and allowed wording have been reviewed against
`docs/release-provider-scope.md` for the exact claim being made.

### designer-walkthrough-review

Pass only when a real or moderated workflow walkthrough records participant
role, Figma environment, activation milestone, observed activation path status,
value signal understood, expected action, actual action, confusion point, task completion,
critical confusion, where am I, how did I get here, what do I click next, what does this do, and release evidence status for the claim scope.

### setup-diagnostics-review

Pass only when setup diagnostics have been reviewed for wrong token scope,
missing manifest domain, bad base URL, invalid project/repository fields,
blocked API access, permission mismatch, and safe next-action copy.

### support-safe-troubleshooting-review

Pass only when troubleshooting output, copied diagnostics, UI notices, logs, and
support instructions are redacted and actionable without exposing secrets,
provider payloads, stack traces, customer data, or credentialed URLs.

### manifest-domain-review

Pass only when the claim's Figma manifest strategy is reviewed for every
enterprise, self-managed, data-center, server, or on-premise provider host. The
artifact must distinguish customer-specific manifests from internal wildcard or
broad-domain pilots.

### deployed-backend-smoke

Pass only when the deployed Worker/API endpoint, configured bindings, CORS
behavior for plugin-facing routes, health route, version/build identity, and
basic failure envelope have been verified outside the local scaffold.

### backend-tenant-security-review

Pass only when backend tenant isolation, auth/session handling, secret custody,
OAuth/webhook boundaries, rate limiting, audit records, redaction, and data
retention are reviewed for the deployed backend claim.

### backend-ha-sla-review

Pass only when production HA/SLA evidence exists for the deployed backend,
including deployment topology, incident response, monitoring/alerting,
backup/restore where applicable, load evidence, and operational ownership.

## Deferred Evidence

| deferred item | reason | trigger |
| --- | --- | --- |
| Credentialed live provider checks | Requires configured sandbox credentials. | Enterprise/provider pilot. |
| Backend HA/SLA evidence | Requires deployed backend. | Backend production readiness. |
| Socket quota-consuming scan | Requires token/quota policy. | Dependency release review. |
