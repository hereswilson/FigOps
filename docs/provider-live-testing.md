# Live Provider Testing

This lane validates provider APIs against real endpoints without making live calls part of default verification. It is for customer-facing integration confidence, not for normal local TDD.

## Lanes

- **public-read canaries:** unauthenticated, read-only checks against safe public provider surfaces. GitHub and GitLab provide full issue/source-control read canaries. Bitbucket Cloud provides source-control read canaries. Jira Cloud and YouTrack Cloud provide public demo issue canaries. Confluence provides public documentation/content canaries. Trello provides metadata-only reachability canaries.
- **credentialed sandbox:** read-only checks against a configured sandbox tenant, workspace, repo, board, sheet, or project.
- **customer-owned demo:** same harness as credentialed sandbox, but aimed at enterprise demo or customer lab environments.

Live write probes are intentionally disabled in this plugin-only harness. Comment/status/spec write probes need a disposable target, cleanup policy, and preferably backend-side tenant approval before they are enabled.

## Scripts

Run public read canaries:

```sh
pnpm test:provider-live:public
```

Run credentialed sandbox canaries:

```sh
pnpm test:provider-live:sandbox
```

Capture release-readable status without treating missing credentials as a provider failure:

```sh
node scripts/run-provider-live-tests.mjs sandbox --json
```

The JSON status is `passed`, `failed`, or `blocked`. Missing sandbox config reports
`status: "blocked"` and `releaseEvidenceStatus: "deferred"` so release evidence can
distinguish "not configured for this release" from an actual provider/API failure.

Sandbox tests require one of:

```sh
FIGOPS_PROVIDER_SANDBOX_CONFIG='{"readProbes":[...]}'
FIGOPS_PROVIDER_SANDBOX_CONFIG_PATH=./provider-sandbox.local.json
```

The runner sets `FIGOPS_RUN_PROVIDER_LIVE_TESTS` internally. The default `pnpm test` and `pnpm verify:full` lanes exclude live-provider tests.

## Sandbox Config

Example:

```json
{
  "readProbes": [
    {
      "provider": "jira-cloud",
      "sampleOperation": "Get issue",
      "url": "https://example.atlassian.net/rest/api/3/issue/FIG-1",
      "expectedShape": "object",
      "headers": {
        "Authorization": "Basic <base64-email-token>"
      }
    }
  ]
}
```

Supported `expectedShape` values are `array`, `object`, and `any-json`.

Write probes remain non-executed by the current read-smoke harness. If a future
tenant-approved run includes `writeProbes`, parsing requires both
`FIGOPS_PROVIDER_SANDBOX_ALLOW_WRITES=1` and a non-empty `cleanupPolicy` on each
write probe. The current sandbox smoke still runs only `GET` read probes.

## Safety Rules

- Live tests are opt-in and excluded from `verify:full`.
- Public canaries must be HTTPS, read-only, unauthenticated, and labeled with their actual coverage scope.
- Sandbox canaries are read-only by default.
- Missing sandbox credentials are reported as blocked/deferred evidence, not provider failure.
- Write probes require explicit allow-writes configuration plus cleanup policy metadata.
- Secrets may appear in request headers, but reports redact tokens and credential-shaped URLs.
- Provider responses must be JSON unless the provider capability explicitly requires another content type later.
- Redirects to unexpected hosts are warnings or errors, not silently followed.

## Customer-Facing Strategy

Use deterministic fixture/provider-contract tests for default CI. Use public-read live tests for low-cost drift signal. Use credentialed sandbox or customer-owned demo probes before enterprise rollout, pilot onboarding, or provider adapter changes that affect a specific customer platform. Public demo, documentation, and metadata canaries must not be treated as proof that tenant-specific permissions, scopes, writes, or enterprise hosts work.
