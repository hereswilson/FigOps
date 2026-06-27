import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const doc = () => readFileSync("docs/release-readiness-claim-matrix.md", "utf8");

const requiredStatuses = [
  "claim-allowed",
  "claim-blocked",
  "claim-deferred",
  "evidence-required"
] as const;

const requiredClaims = [
  "Local development demo",
  "Internal design-system pilot",
  "Enterprise provider pilot",
  "Public Figma Community release",
  "Backend-enabled enterprise release"
] as const;

describe("release readiness claim matrix", () => {
  it("keeps release claims separate from automated green checks", () => {
    const text = doc();

    [
      "Release Readiness Claim Matrix",
      "Green automated tests are necessary but not sufficient",
      "manual Figma Desktop/Web import",
      "credentialed provider sandbox",
      "package artifact provenance",
      "known limitations",
      "releaseEvidenceStatus"
    ].forEach((term) => {
      expect(text).toContain(term);
    });

    requiredStatuses.forEach((status) => {
      expect(text).toContain(status);
    });
  });

  it("states exactly which claims are allowed, blocked, deferred, or evidence-required", () => {
    const text = doc();

    requiredClaims.forEach((claim) => {
      expect(text).toContain(claim);
      expect(text).toMatch(
        new RegExp(`${escapeRegExp(claim)}[\\s\\S]*(claim-allowed|claim-blocked|claim-deferred|evidence-required)`)
      );
      expect(text).toMatch(
        new RegExp(`${escapeRegExp(claim)}[\\s\\S]*(docs/figma-runtime-release-evidence.md|docs/provider-live-testing.md|docs/backend-boundary-capability-matrix.md|docs/release-evidence-ledger.md)`)
      );
    });
  });

  it("requires package provenance, provider exclusions, runtime rows, and known limitations before release readiness", () => {
    const text = doc();

    [
      "artifact hash",
      "artifact size",
      "artifact timestamp",
      "dist/manifest.json",
      "dist/plugin.js",
      "dist/ui.html",
      "provider exclusions",
      "docs/release-provider-scope.md",
      "Web/published import",
      "Dev Mode codegen",
      "plugin-data/relaunch",
      "workflow chrome zero-state",
      "Backend scaffold/API exists",
      "Do not claim deployed backend support"
    ].forEach((term) => {
      expect(text).toContain(term);
    });
  });

  it("documents executable release claim IDs for every claim in the matrix", () => {
    const text = doc();

    [
      "local-development-demo",
      "internal-design-system-pilot",
      "enterprise-provider-pilot",
      "public-figma-community-release",
      "backend-enabled-enterprise-release",
      "security:osv",
      "known-limitations-review",
      "provider-scope-review",
      "designer-walkthrough-review",
      "setup-diagnostics-review",
      "support-safe-troubleshooting-review",
      "manifest-domain-review",
      "backend-tenant-security-review",
      "backend-ha-sla-review",
      "--assert-claim"
    ].forEach((term) => {
      expect(text).toContain(term);
    });
  });

  it("treats current package provenance as evidenced while preserving runtime and provider blockers", () => {
    const text = doc();

    expect(text).toContain("Current package artifact provenance is recorded through the strict artifact gate");
    expect(text).toContain("pnpm release:evidence:artifacts");
    expect(text).not.toContain("current package artifact provenance are pending");
    expect(text).toContain("Web/published import");
    expect(text).toContain("Credentialed provider sandbox");
    expect(text).toContain("Do not call the plugin public-release ready");
  });

  it("keeps local demo scoped to Desktop workflow evidence while requiring exact package freshness", () => {
    const text = doc();

    expect(text).toMatch(/\| Local development demo \| evidence-required \|/);
    expect(text).toContain("Desktop workflow chrome zero-state behavior in real Figma Desktop");
    expect(text).toContain("workflow-chrome-desktop-zero-state");
    expect(text).toContain("reports/release-results.json");
    expect(text).toContain("local-development-demo executable claim assertion is stale");
    expect(text).toContain("current-package Desktop import, selected-node codegen, and clientStorage reopen evidence are recorded");
    expect(text).toContain("scoped command evidence has been refreshed");
    expect(text).toContain("manual Desktop evidence must be rerun after current artifact timestamps");
    expect(text).not.toContain("older Desktop import, selected-node codegen, and clientStorage reopen evidence are refreshed");
    expect(text).toContain("older Desktop manual rows are stale relative to current artifacts");
    expect(text).toContain("`workflow-chrome-zero-state` remains pending for Desktop/Web release claims");
    expect(text).not.toContain("Public Figma Community release | claim-allowed");
  });
});

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
