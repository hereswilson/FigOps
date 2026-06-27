import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const readPackages = () =>
  readFileSync("docs/bulletproofing-work-packages.md", "utf8");

const requiredPackageFields = [
  "Rank",
  "Package",
  "Areas",
  "Value Gate answer",
  "First red test",
  "Implementation target",
  "Verification lane",
  "Evidence still required",
  "Stop condition"
] as const;

const requiredPackages = [
  "BP-001 Workflow CTA Clarity",
  "BP-002 Provider Tier Evidence",
  "BP-003 Real Figma Runtime Evidence Gate",
  "BP-004 Malicious Provider Payload Hardening",
  "BP-005 Performance Bottleneck Ranking",
  "BP-006 Dependency Value Gate",
  "BP-007 Backend Boundary Truthfulness",
  "BP-008 Release Readiness Evidence"
] as const;

describe("bulletproofing TDD work packages", () => {
  it("keeps a ranked implementation queue tied to the scoreboard", () => {
    const doc = readPackages();

    [
      "Bulletproofing TDD Work Packages",
      "docs/bulletproofing-scoreboard.md",
      "Assessment Source",
      "Ranking Rule"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });

    requiredPackageFields.forEach((field) => {
      expect(doc).toContain(field);
    });

    requiredPackages.forEach((workPackage) => {
      expect(doc).toContain(workPackage);
    });
  });

  it("keeps implementation honest with TDD and evidence stop conditions", () => {
    const doc = readPackages();

    [
      "red-green-refactor",
      "do not promote claims",
      "manual Figma Desktop/Web import",
      "credentialed provider sandbox",
      "pnpm release:evidence:artifacts",
      "pnpm performance:evidence",
      "backend-required",
      "shared-contract changes stay centralized",
      "pnpm test:governance"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });

    expect(doc).toContain("artifact provenance strict gate");
    expect(doc).toContain("performance evidence strict gate");
    expect(doc).not.toContain("current build artifact provenance remain pending");
    expect(doc).not.toContain("exact release-candidate provenance");
    expect(doc).not.toContain("Latest report artifact provenance before release");
  });

  it("records the current provider-scope and dependency supply-chain increments", () => {
    const doc = readPackages();

    [
      "Provider release-scope matrix",
      "docs/release-provider-scope.md",
      "tests/docs/release-provider-scope.test.ts",
      "cataloged providers from release-supported provider claims",
      "Explicit allowBuilds policy",
      "Workspace dependency audit",
      "pnpm-workspace.yaml",
      "scripts/check-dependency-updates.mjs --workspace",
      "tests/security/owasp-hardening.test.ts",
      "deny-by-default build-script decisions"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("records safe provider markdown rendering as security and designer-native UI evidence", () => {
    const doc = readPackages();

    [
      "Safe provider markdown rendering",
      "tests/task-management/rich-text-content.test.tsx",
      "renders provider markdown into readable blocks while neutralizing unsafe links",
      "raw HTML inside provider markdown as inert text",
      "unsafe provider links"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("records generated handoff artifact redaction as security evidence", () => {
    const doc = readPackages();

    [
      "Generated handoff artifact redaction",
      "tests/code-generation/code-generation.test.ts",
      "redacts secret-shaped values and escapes unsafe attribute text in generated snippets",
      "generated handoff artifacts",
      "token-shaped values"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("records provider-returned link host policy as security evidence", () => {
    const doc = readPackages();

    [
      "Provider-returned link host policy",
      "tests/provider-contracts/provider-content-trust-rollout.test.ts",
      "requires provider-returned links to name trusted provider hosts explicitly",
      "non-empty provider-host allowlists",
      "unscoped provider-returned links"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("records the Figma manifest wildcard pilot profile gate as release/security evidence", () => {
    const doc = readPackages();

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

  it("records workflow stage live-region announcements as dynamic accessibility evidence", () => {
    const doc = readPackages();

    [
      "Workflow stage live-region announcements",
      "tests/ui/workflow-shell.test.tsx",
      "announces active workflow stage changes through a polite live region",
      "Workflow stage",
      "aria-live"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("records codegen semantic feedback as workflow and accessibility evidence", () => {
    const doc = readPackages();

    [
      "Code generation semantic feedback",
      "tests/ui/codegen-progressive-disclosure.test.tsx",
      "tests/e2e/workflow-map.e2e.ts",
      "announces generation success and codegen failures through named semantic feedback",
      "reports codegen browser failures as safe named feedback without leaking provider errors",
      "codegen-error",
      "Code generation feedback",
      "Snippet could not be generated"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("records Settings setup CTA consolidation as workflow clarity evidence", () => {
    const doc = readPackages();

    [
      "Settings setup CTA consolidation",
      "tests/ui/settings-progressive-disclosure.test.tsx",
      "keeps Save and Run diagnostics inside the guided setup wizard",
      "duplicated setup CTAs",
      "Settings header keeps credential clearing only"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("records workflow primary CTA alignment as product workflow evidence", () => {
    const doc = readPackages();

    [
      "Workflow primary CTA alignment",
      "tests/ui/workflow-map-ui-alignment.test.tsx",
      "renders the audited primary action as the active panel CTA",
      "Fetch task",
      "Build Component Map",
      "Load preview",
      "without adding duplicate global next buttons"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("records concise screen-orientation disclosure as product workflow evidence", () => {
    const doc = readPackages();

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

  it("records activation path evidence as product workflow evidence", () => {
    const doc = readPackages();

    [
      "Activation path evidence",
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

  it("records dynamic workflow accessibility coverage as product workflow evidence", () => {
    const doc = readPackages();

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

  it("records responsive workflow browser evidence as product workflow evidence", () => {
    const doc = readPackages();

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

  it("records executable release-claim assertions as release evidence", () => {
    const doc = readPackages();

    [
      "Executable release-claim assertion",
      "--assert-claim",
      "evaluateReleaseEvidenceClaim",
      "readRecordedManualEvidence",
      "docs/figma-runtime-release-evidence.md",
      "Manual Evidence Status",
      "local-development-demo",
      "internal-design-system-pilot",
      "public-figma-community-release",
      "enterprise-provider-pilot",
      "backend-enabled-enterprise-release",
      "known-limitations-review",
      "provider-scope-review",
      "designer-walkthrough-review",
      "security:osv",
      "backend-tenant-security-review",
      "planned command rows, missing artifacts, stale artifacts, stale manual evidence, stale package-dependent command evidence, or pending manual rows"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("records the stricter local demo workflow-chrome release blocker", () => {
    const doc = readPackages();

    [
      "workflow-chrome-desktop-zero-state",
      "workflow-chrome-zero-state",
      "`workflow-chrome-zero-state` remains pending for Desktop/Web release claims",
      "current-package Desktop import, selected-node codegen, and clientStorage reopen evidence",
      "local demo evidence-required until manual evidence is rerun against current artifacts",
      "reports/release-results.json",
      "manual Figma Desktop workflow chrome rerun",
      "exact-package freshness",
      "newest release artifact"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });

    expect(doc).not.toContain("local demo remains evidence-required");
    expect(doc).toContain("older Desktop manual rows are stale relative to current artifacts");
  });

  it("records release artifact size budgets as performance and release evidence", () => {
    const doc = readPackages();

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

  it("records subagent findings as concrete package inputs", () => {
    const doc = readPackages();

    [
      "Subagent Findings Incorporated",
      "Release Evidence Agent",
      "release ledger assert-ready gap",
      "separate Desktop/Web runtime evidence",
      "provider sandbox pilot scope",
      "centralized known limitations",
      "package artifact provenance",
      "Product/UI Workflow Agent",
      "Pending Sync recovery",
      "Stage-specific CTA hierarchy",
      "Designer-native wording",
      "Accessibility and E2E evidence",
      "Manual workflow evidence",
      "Dependency/Backend Boundary Agent",
      "Dependency Value Gate Ledger",
      "Workspace Tooling Audit Coverage",
      "Plugin/Backend Bundle Separation",
      "Backend Capability Status Matrix",
      "Backend-Only Todo Activation Gate",
      "Provider Honesty Agent",
      "Provider capability tier model",
      "Capability promotion evidence gate",
      "API sample profiles",
      "Setup diagnostics readiness",
      "Live/sandbox evidence ledger",
      "Security/Trust Agent",
      "Documentation provider URL trust",
      "Documentation plugin bridge validation",
      "Generated documentation content trust",
      "Settings persistence trust",
      "Backend webhook trust boundary",
      "Performance Agent",
      "Runtime performance budget sharpness",
      "Bottleneck evidence wiring",
      "p99 sample stability",
      "Browser-visible workflow performance",
      "TypeScript diagnostics hotspot governance"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });
});
