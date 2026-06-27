import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const workspaceRoot = process.cwd();
const docPath = "docs/product-activation-pilot-success.md";

const requiredActivationMilestones = [
  "Connect provider",
  "Link real work item",
  "Read acceptance criteria",
  "Generate first handoff package",
  "Review pending sync",
  "Verify build or record QA decision"
] as const;

const requiredPilotSignals = [
  "Activation completion",
  "Time to first handoff",
  "Setup diagnostic resolution",
  "Manual Figma runtime evidence",
  "Credentialed provider sandbox evidence",
  "CSAT"
] as const;

describe("product activation and pilot success governance", () => {
  it("keeps a source-backed activation and pilot-success ledger", () => {
    expect(existsSync(join(workspaceRoot, ...docPath.split("/")))).toBe(true);

    const doc = readWorkspaceFile(docPath);

    [
      "Product Activation And Pilot Success",
      "Source Basis",
      "lennysnewsletter.com/p/what-is-a-good-activation-rate",
      "lennysnewsletter.com/p/how-to-determine-your-activation",
      "lennysnewsletter.com/p/five-steps-to-starting-your-plg-motion",
      "lennysnewsletter.com/p/linears-secret-to-building-beloved-b2b-products-nan-yu",
      "lennysnewsletter.com/p/how-figma-builds-product",
      "lennysnewsletter.com/p/from-figma-to-claude-code-and-back",
      "lennysnewsletter.com/p/finding-product-market-fit",
      "lennysnewsletter.com/p/scaling-your-b2b-growth-engine",
      "lennysnewsletter.com/p/the-ux-research-reckoning-is-here",
      "lennysnewsletter.com/p/finding-your-bullseye-customer-michael-margolis",
      "lennysnewsletter.com/p/the-internal-ai-tool-thats-transforming",
      "lennysnewsletter.com/p/mastering-onboarding-lauryn-isford",
      "lennysnewsletter.com/p/sales-bottom-up",
      "docs/designer-hci-knowledge-base.md",
      "docs/workflows/market-backed-workflow.md",
      "src/app/workflows/WorkflowMap.ts",
      "productActivationPath",
      "docs/figma-runtime-release-evidence.md"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("defines the first useful FigOps activation path without relying on vanity metrics", () => {
    const doc = readWorkspaceFile(docPath);

    requiredActivationMilestones.forEach((milestone) => {
      expect(doc, `missing activation milestone: ${milestone}`).toContain(milestone);
    });

    [
      "leading indicator",
      "predictive of continued use",
      "not sign-in",
      "not NPS",
      "designer-visible value"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("keeps every activation milestone tied to value, evidence, and release rules", () => {
    const doc = readWorkspaceFile(docPath);

    ["Milestone Evidence Matrix", "Value signal", "Evidence required", "Release rule"].forEach(
      (term) => {
        expect(doc).toContain(term);
      }
    );

    requiredActivationMilestones.forEach((milestone) => {
      const rowPattern = new RegExp(`\\|\\s*\\*\\*${escapeRegExp(milestone)}\\*\\*\\s*\\|`);
      expect(doc, `missing evidence row for ${milestone}`).toMatch(rowPattern);
    });

    [
      "manual pilot walkthrough",
      "credentialed provider sandbox",
      "manual Figma runtime evidence",
      "tests/app/workflow-map.test.ts"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("keeps productized workflow lessons tied to FigOps UI and pilot decisions", () => {
    const doc = readWorkspaceFile(docPath);

    [
      "option space",
      "bidirectional design-code loop",
      "show value earlier",
      "enterprise pilot",
      "design partner",
      "one company to love FigOps",
      "self-serve activation",
      "one contextual primary action",
      "multi-player B2B activation",
      "avoid enterprise bloat",
      "simpler onboarding UI/UX",
      "showing value earlier",
      "design-system-backed prototypes",
      "guided setup wizard",
      "sales-assisted enterprise readiness",
      "demos before memos"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("maps pilot success signals to evidence lanes and release blockers", () => {
    const doc = readWorkspaceFile(docPath);

    requiredPilotSignals.forEach((signal) => {
      expect(doc, `missing pilot signal: ${signal}`).toContain(signal);
    });

    [
      "pnpm test:e2e",
      "pnpm test:runtime",
      "pnpm test:providers",
      "pnpm test:governance",
      "manual Figma Desktop/Web import",
      "pending rows block release readiness",
      "customer-specific manifest"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("defines pass criteria for designer walkthrough release evidence", () => {
    const doc = readWorkspaceFile(docPath);

    [
      "Designer Walkthrough Evidence",
      "designer-walkthrough-review",
      "designer",
      "developer",
      "PM",
      "activation milestone",
      "observed activation path status",
      "value signal understood",
      "expected action",
      "actual action",
      "task completion",
      "time to first handoff",
      "confusion points",
      "critical confusion",
      "release blocker"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });
});

const readWorkspaceFile = (path: string): string =>
  readFileSync(join(workspaceRoot, ...path.split("/")), "utf8");

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
