import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { workflowMap } from "@app/workflows/WorkflowMap";
import { scoreWorkflowMapWithRubric } from "@app/workflows/WorkflowAuditRubric";
import { renderWorkflowAuditReport } from "@app/workflows/WorkflowAuditReport";

const workspaceRoot = process.cwd();

describe("workflow audit documentation", () => {
  it("documents the research-backed workflow audit method", () => {
    const method = readWorkspaceFile("docs/workflows/workflow-audit-method.md");

    [
      "Workflow Audit Method",
      "Executable Checks",
      "Research-Backed Rubric",
      "Nielsen Norman Group",
      "WCAG",
      "WAI-ARIA",
      "Cognitive walkthrough",
      "Fitts",
      "Hick",
      "OWASP",
      "FMEA",
      "TDD Usage"
    ].forEach((term) => {
      expect(method).toContain(term);
    });
  });

  it("keeps the first workflow audit report checked in and actionable", () => {
    const report = readWorkspaceFile("docs/workflows/workflow-audit-report.md");

    [
      "Workflow Audit Report",
      "Overall automated score",
      "No automated workflow findings",
      "Manual Review Prompts",
      "Potential Improvements",
      "Evidence"
    ].forEach((term) => {
      expect(report).toContain(term);
    });
  });

  it("keeps the checked-in workflow audit report generated from the current rubric", () => {
    const report = readWorkspaceFile("docs/workflows/workflow-audit-report.md");

    expect(report).toBe(renderWorkflowAuditReport(workflowMap, scoreWorkflowMapWithRubric(workflowMap)));
  });

  it("documents the workflow audit regeneration command instead of leaving report generation as a todo", () => {
    const report = readWorkspaceFile("docs/workflows/workflow-audit-report.md");
    const packageJson = readWorkspaceFile("package.json");

    expect(packageJson).toContain('"docs:workflow-audit"');
    expect(packageJson).toContain("node scripts/write-workflow-audit-report.mjs --write");
    expect(report).not.toContain(
      "Add a small script that writes this report from `scoreWorkflowMapWithRubric(workflowMap)`"
    );
    expect(report).toContain("Regenerate with `pnpm docs:workflow-audit`.");
  });

  it("defines the manual designer walkthrough evidence template", () => {
    const report = readWorkspaceFile("docs/workflows/workflow-audit-report.md");

    [
      "Designer Walkthrough Evidence Template",
      "designer-walkthrough-review",
      "participant role",
      "Figma environment",
      "stage",
      "activation milestone",
      "Connect provider",
      "Link real work item",
      "Read acceptance criteria",
      "Generate first handoff package",
      "Review pending sync",
      "Verify build or record QA decision",
      "observed activation path status",
      "value signal understood",
      "expected next action",
      "actual next action",
      "confusion point",
      "task completion",
      "critical confusion unresolved",
      "release evidence status"
    ].forEach((term) => {
      expect(report).toContain(term);
    });
  });

  it("documents the code-owned product activation path", () => {
    const workflowMap = readWorkspaceFile("docs/workflows/workflow-map.md");

    [
      "Product Activation Path",
      "productActivationPath",
      "actionId",
      "successStateId",
      "docs/product-activation-pilot-success.md",
      "plugin-local"
    ].forEach((term) => {
      expect(workflowMap).toContain(term);
    });
  });
});

const readWorkspaceFile = (path: string): string =>
  readFileSync(join(workspaceRoot, ...path.split("/")), "utf8");
