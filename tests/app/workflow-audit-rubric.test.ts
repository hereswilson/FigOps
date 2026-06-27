import { describe, expect, it } from "vitest";
import { workflowMap, type WorkflowMap } from "@app/workflows/WorkflowMap";
import {
  defaultWorkflowAuditRubric,
  scoreWorkflowMapWithRubric
} from "@app/workflows/WorkflowAuditRubric";
import { generateWorkflowAuditReport } from "@app/workflows/WorkflowAuditReport";

describe("workflow audit rubric", () => {
  it("scores the shipped workflow map across research-backed audit dimensions", () => {
    const scorecard = scoreWorkflowMapWithRubric(workflowMap);

    expect(scorecard.overall.score).toBe(scorecard.overall.maxScore);
    expect(scorecard.overall.percent).toBe(100);
    expect(scorecard.criteria.map((criterion) => criterion.id)).toEqual([
      "visibility-of-system-status",
      "recognition-over-recall",
      "progressive-disclosure",
      "error-prevention-and-recovery",
      "provider-capability-clarity",
      "security-privacy-trust",
      "backend-honesty",
      "screen-orientation-questions",
      "market-evidence-traceability",
      "test-evidence-traceability"
    ]);
    expect(scorecard.criteria.every((criterion) => criterion.status === "pass")).toBe(true);
    expect(scorecard.manualReviewPrompts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          dimension: "Cognitive walkthrough",
          prompt: expect.stringContaining("designer")
        }),
        expect.objectContaining({
          dimension: "Accessibility",
          prompt: expect.stringContaining("keyboard")
        })
      ])
    );
  });

  it("flags workflow anti-patterns with specific dimensions and affected workflows", () => {
    const brokenMap: WorkflowMap = {
      ...workflowMap,
      workflows: workflowMap.workflows.map((workflow) => {
        if (workflow.id !== "settings") {
          return workflow;
        }

        return {
          ...workflow,
          userActions: [
            {
              id: "run-diagnostics",
              label: "Run diagnostics",
              kind: "diagnostic",
              isPrimary: true,
              ownerSlice: "settings-management",
              requiresProvider: true,
              requiredCapabilities: []
            },
            {
              id: "clear-credentials",
              label: "Clear stored credentials",
              kind: "local-write",
              isPrimary: true,
              ownerSlice: "settings-management",
              feedback: { pending: "", success: "", failure: "" },
              recoveryActions: []
            },
            {
              id: "force-oauth-sync",
              label: "Force OAuth sync",
              kind: "provider-write",
              ownerSlice: "settings-management",
              requiresBackend: true,
              feedback: {
                pending: "Syncing.",
                success: "Synced.",
                failure: "Sync failed."
              },
              recoveryActions: ["Retry"]
            }
          ],
          screenQuestions: {
            ...workflow.screenQuestions,
            whereAmI: "",
            whatDoIClickNext: "Guess what to do."
          },
          marketEvidenceRefs: [],
          testEvidence: []
        };
      })
    };

    const scorecard = scoreWorkflowMapWithRubric(brokenMap);

    expect(scorecard.overall.percent).toBeLessThan(100);
    expect(failedCriterionIds(scorecard)).toEqual(
      expect.arrayContaining([
        "visibility-of-system-status",
        "progressive-disclosure",
        "error-prevention-and-recovery",
        "provider-capability-clarity",
        "backend-honesty",
        "screen-orientation-questions",
        "market-evidence-traceability",
        "test-evidence-traceability"
      ])
    );
    expect(scorecard.criteria.flatMap((criterion) => criterion.findings)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          workflowId: "settings",
          actionId: "run-diagnostics",
          message: expect.stringContaining("required capabilities")
        }),
        expect.objectContaining({
          workflowId: "settings",
          actionId: "clear-credentials",
          message: expect.stringContaining("confirmation")
        }),
        expect.objectContaining({
          workflowId: "settings",
          actionId: "force-oauth-sync",
          message: expect.stringContaining("backend-assisted")
        })
      ])
    );
  });

  it("generates a concise markdown report with score, findings, and manual prompts", () => {
    const scorecard = scoreWorkflowMapWithRubric(workflowMap);
    const report = generateWorkflowAuditReport(scorecard);

    expect(report).toContain("# Workflow Audit Report");
    expect(report).toContain(
      `Overall automated score: ${scorecard.overall.score}/${scorecard.overall.maxScore}`
    );
    expect(report).toContain("| visibility-of-system-status | pass |");
    expect(report).toContain("No automated workflow findings.");
    expect(report).toContain("## Manual Review Prompts");
    expect(report).toContain("Cognitive walkthrough");
    expect(report).toContain("Accessibility");
  });

  it("keeps the rubric source-backed instead of opinion-only", () => {
    defaultWorkflowAuditRubric.forEach((criterion) => {
      expect(criterion.sourceRefs.length, `${criterion.id} source references`).toBeGreaterThan(0);
      expect(criterion.summary, `${criterion.id} summary`).not.toEqual("");
    });
  });
});

const failedCriterionIds = (
  scorecard: ReturnType<typeof scoreWorkflowMapWithRubric>
): readonly string[] =>
  scorecard.criteria
    .filter((criterion) => criterion.status !== "pass")
    .map((criterion) => criterion.id);
