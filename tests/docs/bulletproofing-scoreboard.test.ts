import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const readScoreboard = () =>
  readFileSync("docs/bulletproofing-scoreboard.md", "utf8");

const requiredAreas = [
  "Product Workflow Clarity",
  "Architecture Value",
  "Provider Honesty",
  "Real Figma Runtime Evidence",
  "Security And Trust",
  "Designer-Native UI",
  "Performance",
  "Dependency Discipline",
  "Backend Boundary Honesty",
  "Release Evidence"
] as const;

describe("bulletproofing scoreboard", () => {
  it("turns the Engineering Value Gate into ten auditable hardening areas", () => {
    const doc = readScoreboard();

    [
      "Bulletproofing Scoreboard",
      "Engineering Value Gate",
      "Value Gate answer",
      "Current evidence",
      "Weakness/risk",
      "Next TDD package",
      "Owner lane",
      "Verification lane",
      "Manual/backend/provider evidence",
      "Status"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });

    requiredAreas.forEach((area) => {
      expect(doc).toContain(area);
    });
  });

  it("keeps each area tied to concrete evidence and verification lanes", () => {
    const doc = readScoreboard();

    [
      "pnpm test:governance",
      "pnpm test:providers",
      "pnpm test:integration",
      "pnpm test:runtime",
      "pnpm figma:preflight",
      "pnpm test:e2e",
      "pnpm test:performance",
      "pnpm performance:evidence",
      "pnpm build",
      "pnpm release:evidence:artifacts",
      "--assert-claim",
      "readRecordedManualEvidence",
      "docs/figma-runtime-release-evidence.md",
      "Manual Evidence Status",
      "all five release claim profiles",
      "known-limitations-review",
      "provider-scope-review",
      "security:osv",
      "backend-tenant-security-review",
      "evaluateReleaseEvidenceClaim",
      "manual Figma Desktop/Web import",
      "credentialed provider sandbox"
    ].forEach((evidence) => {
      expect(doc).toContain(evidence);
    });

    expect(doc).toContain("artifact provenance strict gate");
    expect(doc).toContain("performance evidence strict gate");
    expect(doc).not.toContain("artifact provenance pending");
    expect(doc).not.toContain("current artifact provenance by themselves");
    expect(doc).not.toContain("release artifact review and deployed/backend load evidence pending");
  });

  it("rolls up provider release-scope and supply-chain build-script evidence", () => {
    const doc = readScoreboard();

    [
      "docs/release-provider-scope.md",
      "tests/docs/release-provider-scope.test.ts",
      "cataloged providers from release-supported provider claims",
      "pnpm-workspace.yaml",
      "allowBuilds",
      "deny-by-default build-script decisions",
      "tests/security/owasp-hardening.test.ts"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("rolls up Settings setup CTA consolidation as product workflow evidence", () => {
    const doc = readScoreboard();

    [
      "Settings setup CTA consolidation",
      "tests/ui/settings-progressive-disclosure.test.tsx",
      "setup Save and Run diagnostics stay in the setup wizard",
      "duplicated setup CTAs",
      "Settings header keeps credential clearing only"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("rolls up workflow primary CTA alignment as product workflow evidence", () => {
    const doc = readScoreboard();

    [
      "Workflow primary CTA alignment",
      "tests/ui/workflow-map-ui-alignment.test.tsx",
      "audited primary action",
      "active panel CTA",
      "Fetch task",
      "Build Component Map",
      "Load preview"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("rolls up concise screen-orientation disclosure as product workflow evidence", () => {
    const doc = readScoreboard();

    [
      "Concise screen-orientation disclosure",
      "Where you are",
      "Next",
      "Help for this step",
      "How you got here",
      "What this does",
      "tests/ui/workflow-map-ui-alignment.test.tsx"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("rolls up activation path evidence as product workflow evidence", () => {
    const doc = readScoreboard();

    [
      "activation path evidence",
      "Handoff path",
      "Evidence needed",
      "Release rule",
      "browser-visible activation path states",
      "tests/app/workflow-home-model.test.ts",
      "tests/ui/workflow-shell.test.tsx",
      "tests/e2e/workflow-map.e2e.ts"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("rolls up dynamic workflow accessibility coverage as product and designer UI evidence", () => {
    const doc = readScoreboard();

    [
      "Dynamic workflow accessibility coverage",
      "tests/ui/dynamic-accessibility.test.tsx",
      "Connection diagnostics",
      "Pending sync",
      "Code generation feedback",
      "Visual QA overlay",
      "Visual QA workspace",
      "high-risk workflow states"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("rolls up responsive workflow browser evidence as product and designer UI evidence", () => {
    const doc = readScoreboard();

    [
      "Responsive workflow browser evidence",
      "tests/e2e/workflow-map.e2e.ts",
      "compact, standard, and wide plugin widths",
      "no horizontal overflow",
      "stage description",
      "Help for this step"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("rolls up provider-returned link host policy as security evidence", () => {
    const doc = readScoreboard();

    [
      "Provider-returned link host policy",
      "tests/provider-contracts/provider-content-trust-rollout.test.ts",
      "non-empty provider-host allowlists",
      "unscoped provider-returned links",
      "schema-valid hostile links"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("rolls up the Figma manifest wildcard pilot profile gate", () => {
    const doc = readScoreboard();

    [
      "Figma manifest wildcard pilot profile gate",
      "tests/app/figma-import-preflight.test.ts",
      "internal-wildcard-pilot",
      "controlled internal wildcard pilot",
      "scripts/figma-import-preflight.mjs"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("rolls up the stricter local demo workflow-chrome release blocker", () => {
    const doc = readScoreboard();

    [
      "local demo evidence-required until manual evidence is rerun against current artifacts",
      "workflow-chrome-desktop-zero-state",
      "workflow-chrome-zero-state",
      "manual Figma Desktop workflow chrome rerun",
      "current-package Desktop import, selected-node codegen, and clientStorage reopen evidence",
      "reports/release-results.json command evidence",
      "exact-package freshness",
      "newest release artifact",
      "`workflow-chrome-zero-state` remains pending"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });

    expect(doc).toContain("older Desktop manual rows are stale relative to current artifacts");
  });

  it("rolls up release artifact size budgets as performance and release evidence", () => {
    const doc = readScoreboard();

    [
      "Release artifact size budgets",
      "tests/meta/agentic-scripts.test.ts",
      "scripts/write-release-evidence.mjs",
      "dist/plugin.js",
      "dist/ui.html",
      "exceeds size budget",
      "pnpm release:evidence:artifacts"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("defines safe subagent assessment lanes before implementation work", () => {
    const doc = readScoreboard();

    [
      "Subagent Assessment Lanes",
      "Product/UI Workflow Agent",
      "Provider Honesty Agent",
      "Security/Trust Agent",
      "Performance Agent",
      "Dependency/Backend Boundary Agent",
      "Release Evidence Agent",
      "disjoint ownership",
      "read-only assessment",
      "shared-contract changes stay centralized"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });
});
