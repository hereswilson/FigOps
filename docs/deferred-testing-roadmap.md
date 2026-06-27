# Deferred Testing Roadmap

This roadmap separates runnable local evidence from test types that require deployed infrastructure, real Figma runtime evidence, live-provider credentials, external assessors, or live users. Do not mark a deferred item complete until its activation trigger exists and the evidence lane is green.

## Local Browser DAST Lite

- **Status:** Implemented now.
- **Runnable evidence:** `pnpm test:dast`, `tests/e2e/security-dast.e2e.ts`, `tests/e2e/plugin-ui-harness.html`.
- **Current scope:** Hostile provider rich text, unsafe provider links, and unsafe plugin URL input inside the browser plugin UI path.
- **Deferred todo:** Full external DAST scanner against a deployed staging Worker/API target.
- **Activation trigger:** A public or private staging backend URL exists with representative routes, auth configuration, CORS, rate limiting, and test credentials.
- **Future evidence:** OWASP ZAP or equivalent DAST report, plus regression tests for any confirmed finding.

## Penetration Testing

- **Status:** Deferred.
- **Runnable evidence:** Local security tests, OWASP coverage tests, `security:osv`, `security:socket`, provider hardening fixtures, and `test:dast`.
- **Current scope:** Automated security hardening and supply-chain checks only.
- **Deferred todo:** Human penetration test or qualified third-party assessment.
- **Activation trigger:** Pilot-ready deployment with real backend auth, provider credential flows, tenant boundaries, and support procedures.
- **Future evidence:** Assessment scope, findings, remediation tests, retest result, and release signoff.

## Load Stress Spike Soak And Scalability

- **Status:** Partially implemented now.
- **Runnable evidence:** `pnpm test:performance`, `tests/performance/system-load-patterns.test.ts`, `tests/performance/backend-performance.test.ts`.
- **Current scope:** Synthetic local Worker/API load bursts, oversized spike rejection, queued-work recovery polling, and p50/p95/p99 hot-path budgets.
- **Deferred todo:** Deployed load, stress, spike, soak, scalability, queue-lag, database-query, and regional failover tests.
- **Activation trigger:** Deployed Cloudflare Worker with D1/KV/R2 bindings, realistic test tenant data, rate-limit policy, and safe non-production credentials.
- **Future evidence:** Load profile, generated traffic limits, p50/p95/p99 latency report, saturation point, error budget, queue lag, memory/CPU signals, and remediation tests.

## Real Figma Desktop And Browser Import

- **Status:** Manual-governed and partially automated.
- **Runnable evidence:** `pnpm figma:preflight`, `pnpm test:runtime`, `docs/manual-figma-runtime-verification.md`, `docs/figma-plugin-runtime-investigation.md`.
- **Current scope:** Manifest/build preflight, Esprima syntax compatibility, fake Figma runtime smoke, selected-node codegen fixture, and manual Figma Desktop checklist.
- **Deferred todo:** Fully automated real Figma Desktop/Web plugin import and canvas manipulation test.
- **Activation trigger:** Stable supported automation path for Figma Desktop/Web plugin import, or a controlled manual release protocol with recorded evidence.
- **Future evidence:** Recorded import result, Figma version, operating system/browser matrix, selected-node codegen proof, saved-settings reopen proof, and Visual QA iframe/CSP proof.

## Cross Platform And Compatibility Matrix

- **Status:** Partially implemented now.
- **Runnable evidence:** `pnpm test:e2e`, Playwright projects for Chromium, Firefox, WebKit, and mobile viewport approximation.
- **Current scope:** Browser harness compatibility for the plugin UI shell and workflows.
- **Deferred todo:** Real Figma Desktop cross-OS validation on Windows, macOS, and relevant browser-hosted Figma targets.
- **Activation trigger:** Release candidate package and access to the target OS/browser/Figma matrix.
- **Future evidence:** Compatibility matrix result, manual or automated run records, and linked regression tests for failures.

## Live Provider Sandboxes

- **Status:** Opt-in and partially implemented.
- **Runnable evidence:** `pnpm test:provider-live:public`, `pnpm test:provider-live:sandbox`, `docs/provider-live-testing.md`.
- **Current scope:** Public read-only canaries plus credentialed sandbox harness when credentials are configured.
- **Deferred todo:** Customer-owned sandbox verification for Tier 1 providers and enterprise/on-prem variants.
- **Activation trigger:** Provider sandbox credentials, tenant permissions, approved test data, and manifest/networkAccess domain allowlist.
- **Future evidence:** Sandbox report, capability matrix, permission diagnostics, API drift notes, and provider-specific remediation tests.

## A/B And Multivariate Testing

- **Status:** Deferred.
- **Runnable evidence:** Designer HCI governance, workflow E2E tests, accessibility tests, visual regression tests, and manual research notes.
- **Current scope:** No live cohort experimentation.
- **Deferred todo:** A/B or multivariate experiments for onboarding, workflow copy, progressive disclosure, and setup success.
- **Activation trigger:** Live user base, consent/privacy posture, analytics event taxonomy, backend event collection, and product decision threshold.
- **Future evidence:** Experiment design, cohort assignment rule, guardrail metrics, outcome report, and TDD regression for the chosen variant.

## Production Recovery Disaster Recovery And HA

- **Status:** Partially implemented locally; production HA deferred.
- **Runnable evidence:** `pnpm test:integration`, `pnpm test:performance`, local outbox/cache/replay tests, backend job-status tests, and local resilience/chaos tests.
- **Current scope:** Local queued writes, stale-while-revalidate data, corrupt storage recovery, provider degradation, and synthetic queued-work polling.
- **Deferred todo:** Durable queue recovery, scheduled sync, centralized audit restore, backup/restore, multi-region failover, webhook replay, and SLA/SLO alerting drills.
- **Activation trigger:** Deployed backend with durable storage, queue/workflow infrastructure, alerting, and tenant/shared-state requirements.
- **Future evidence:** Recovery-time objective, recovery-point objective, failover drill, restore drill, replay drill, queue-lag report, and incident runbook.

## Manual Usability And Research

- **Status:** Deferred as live human evidence; partially covered by automated HCI governance.
- **Runnable evidence:** `test:e2e`, `test:visual-regression`, `tests/docs/designer-hci-knowledge-base.test.ts`, and `docs/designer-hci-knowledge-base.md`.
- **Current scope:** Automated checks for workflow visibility, accessibility, progressive disclosure, terminology, and visual states.
- **Deferred todo:** Moderated usability sessions, cognitive walkthroughs with designers, session review, and qualitative research synthesis.
- **Activation trigger:** Pilot users or internal design partners with representative files and provider environments.
- **Future evidence:** Study plan, findings, severity ranking, design changes, and regression tests for productized fixes.
