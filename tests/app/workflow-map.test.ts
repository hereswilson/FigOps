import { describe, expect, it } from "vitest";
import {
  productActivationPath,
  workflowMap,
  workflowNextActionFromMap,
  workflowPanelLabelsFromMap,
  workflowStepsFromMap,
  type WorkflowMap
} from "@app/workflows/WorkflowMap";
import { auditWorkflowMap } from "@app/workflows/WorkflowAudit";

describe("workflow map", () => {
  it("models the current FigOps workflow as an auditable graph", () => {
    expect(workflowMap.version).toBe(1);
    expect(workflowMap.workflows.map((workflow) => workflow.id)).toEqual([
      "home",
      "settings",
      "tasks",
      "code",
      "map",
      "generate",
      "sync",
      "qa",
      "status"
    ]);

    workflowMap.workflows.forEach((workflow) => {
      expect(workflow.stepLabel, `${workflow.id} step label`).not.toEqual("");
      expect(workflow.panelLabel, `${workflow.id} panel label`).not.toEqual("");
      expect(workflow.primaryGoal, `${workflow.id} primary goal`).not.toEqual("");
      expect(workflow.entryConditions.length, `${workflow.id} entry conditions`).toBeGreaterThan(0);
      expect(workflow.userActions.some((action) => action.isPrimary), `${workflow.id} primary action`)
        .toBe(true);
      expect(workflow.successStates.length, `${workflow.id} success states`).toBeGreaterThan(0);
      expect(workflow.errorStates.length, `${workflow.id} error states`).toBeGreaterThan(0);
      expect(workflow.exitTransitions.length, `${workflow.id} exit transitions`).toBeGreaterThan(0);
      expect(workflow.testEvidence.length, `${workflow.id} test evidence`).toBeGreaterThan(0);
      expect(workflow.marketEvidenceRefs.length, `${workflow.id} market evidence`).toBeGreaterThan(0);

      const primaryAction = workflow.userActions.find((action) => action.isPrimary);
      expect(workflow.screenQuestions.whereAmI, `${workflow.id} answers where am I`).toContain(
        workflow.panelLabel
      );
      expect(
        workflow.screenQuestions.howDidIGetHere,
        `${workflow.id} answers how did I get here`
      ).not.toEqual("");
      expect(
        workflow.screenQuestions.whatDoIClickNext,
        `${workflow.id} answers what do I click next`
      ).toContain(primaryAction?.label);
      expect(
        workflow.screenQuestions.whatDoesThisDo,
        `${workflow.id} answers what does this do`
      ).not.toEqual("");
    });
  });

  it("derives shell navigation labels and next actions from the workflow map", () => {
    expect(workflowStepsFromMap(workflowMap)).toEqual([
      {
        id: "overview",
        label: "Overview",
        target: "home",
        description: "Review current-file status and the next useful move."
      },
      {
        id: "connect",
        label: "Connect",
        target: "settings",
        description: "Validate provider access and capabilities."
      },
      {
        id: "link-task",
        label: "Link",
        target: "tasks",
        description: "Attach the selected frame to work item context."
      },
      {
        id: "prepare",
        label: "Prepare",
        target: "code",
        description: "Scan readiness before mapping, generation, and sync."
      },
      {
        id: "map",
        label: "Map",
        target: "map",
        description: "Map design components, tokens, and stories to implementation references."
      },
      {
        id: "generate",
        label: "Generate",
        target: "generate",
        description: "Generate framework-specific snippets and handoff artifacts."
      },
      {
        id: "sync",
        label: "Sync",
        target: "sync",
        description: "Review diffs, publish documentation, and replay Pending Sync work."
      },
      {
        id: "verify",
        label: "Verify",
        target: "qa",
        description: "Compare the live build visually and record QA decisions."
      },
      {
        id: "status",
        label: "Status",
        target: "status",
        description: "Review task, branch, commit, PR, and handoff status."
      }
    ]);

    expect(workflowPanelLabelsFromMap(workflowMap)).toEqual({
      home: "Overview",
      settings: "Connect",
      tasks: "Link",
      code: "Prepare",
      map: "Map",
      generate: "Generate",
      sync: "Sync",
      qa: "Verify",
      status: "Status"
    });

    expect(workflowNextActionFromMap(workflowMap)).toEqual({
      home: { label: "Next: Connect", target: "settings" },
      settings: { label: "Next: Link", target: "tasks" },
      tasks: { label: "Next: Prepare", target: "code" },
      code: { label: "Next: Map", target: "map" },
      map: { label: "Next: Generate", target: "generate" },
      generate: { label: "Next: Sync", target: "sync" },
      sync: { label: "Next: Verify", target: "qa" },
      qa: { label: "Next: Status", target: "status" },
      status: { label: "Next: Overview", target: "home" }
    });
  });

  it("passes the workflow anti-pattern audit for the shipped map", () => {
    expect(auditWorkflowMap(workflowMap)).toEqual([]);
  });

  it("maps the product activation path to real workflow actions and success states", () => {
    expect(productActivationPath.map((milestone) => milestone.id)).toEqual([
      "connect-provider",
      "link-real-work-item",
      "read-acceptance-criteria",
      "generate-first-handoff-package",
      "review-pending-sync",
      "verify-build-or-record-qa-decision"
    ]);

    const workflowById = new Map(workflowMap.workflows.map((workflow) => [workflow.id, workflow]));

    productActivationPath.forEach((milestone) => {
      const workflow = workflowById.get(milestone.workflowId);
      expect(workflow, `${milestone.id} workflow exists`).toBeDefined();

      const actions = [...(workflow?.userActions ?? []), ...(workflow?.systemActions ?? [])];
      const actionIds = new Set(actions.map((action) => action.id));
      const successStateIds = new Set(
        (workflow?.successStates ?? []).map((state) => state.id)
      );
      const action = actions.find((candidate) => candidate.id === milestone.actionId);

      expect(actionIds, `${milestone.id} action exists`).toContain(milestone.actionId);
      expect(action?.requiresBackend, `${milestone.id} is plugin-local unless explicitly deferred`).not.toBe(
        true
      );
      expect(action?.backendAssisted, `${milestone.id} is plugin-local unless explicitly deferred`).not.toBe(
        true
      );
      expect(successStateIds, `${milestone.id} success state exists`).toContain(
        milestone.successStateId
      );
      expect(milestone.valueSignal.trim(), `${milestone.id} value signal`).not.toEqual("");
      expect(
        milestone.evidenceRequired.length,
        `${milestone.id} evidence required`
      ).toBeGreaterThanOrEqual(2);
      expect(
        milestone.evidenceRequired.join(" "),
        `${milestone.id} evidence should include automated coverage`
      ).toContain("test");
      expect(
        milestone.evidenceRequired.join(" "),
        `${milestone.id} evidence should include observed/manual proof`
      ).toMatch(/manual|pilot|sandbox/i);
      expect(milestone.releaseRule.trim(), `${milestone.id} release rule`).not.toEqual("");
      expect(milestone.sourceRefs, `${milestone.id} source refs`).toContain(
        "docs/product-activation-pilot-success.md"
      );
      expect(milestone.sourceRefs, `${milestone.id} workflow source refs`).toContain(
        "docs/workflows/workflow-map.md"
      );
    });
  });

  it("operationalizes product strategy rules in the workflow model", () => {
    const workflowById = new Map(workflowMap.workflows.map((workflow) => [workflow.id, workflow]));
    const connect = workflowById.get("settings");
    const generate = workflowById.get("generate");
    const verify = workflowById.get("qa");
    const status = workflowById.get("status");

    expect(actionIds(connect)).toEqual(
      expect.arrayContaining([
        "choose-providers",
        "enter-credentials",
        "run-diagnostics",
        "save-settings"
      ])
    );
    expect(textFor(connect)).toContain("guided setup wizard");
    expect(textFor(connect)).toContain("support-safe diagnostics");
    expect(textFor(connect)).toContain("manifest-domain review");

    expect(textFor(generate)).toContain("design-system-backed");
    expect(textFor(generate)).toContain("reviewable handoff package");
    expect(textFor(generate)).toContain("demos before memos");
    expect(generate?.marketEvidenceRefs).toEqual(
      expect.arrayContaining([
        "https://developers.figma.com/docs/code-connect/",
        "https://storybook.js.org/docs/sharing/design-integrations/"
      ])
    );

    expect(textFor(verify)).toContain("build comparison");
    expect(textFor(verify)).toContain("reviewable evidence");
    expect(textFor(verify)).toContain("QA decision");

    expect(textFor(status)).toContain("sales-assisted enterprise readiness");
    expect(textFor(status)).toContain("known limitations");
    expect(textFor(status)).toContain("provider scope");
  });

  it("flags dead ends, hidden provider dependencies, unsafe writes, and backend leakage", () => {
    const brokenMap: WorkflowMap = {
      ...workflowMap,
      workflows: workflowMap.workflows.map((workflow) => {
        if (workflow.id !== "tasks") {
          return workflow;
        }

        return {
          ...workflow,
          userActions: [
            {
              id: "unsafe-comment",
              label: "Add comment",
              kind: "provider-write",
              isPrimary: true,
              ownerSlice: "task-management",
              feedback: { pending: "", success: "", failure: "" },
              recoveryActions: [],
              requiresProvider: true,
              requiredCapabilities: [],
              requiresBackend: true
            }
          ],
          exitTransitions: [{ label: "Unknown next", target: "missing-workflow" as any }]
        };
      })
    };

    expect(auditWorkflowMap(brokenMap).map((finding) => finding.ruleId)).toEqual(
      expect.arrayContaining([
        "workflow.exit-target-exists",
        "workflow.provider-action-declares-capability",
        "workflow.write-action-feedback",
        "workflow.backend-action-marked"
      ])
    );
  });
});

const actionIds = (workflow: WorkflowMap["workflows"][number] | undefined): readonly string[] => [
  ...(workflow?.userActions ?? []).map((action) => action.id),
  ...(workflow?.systemActions ?? []).map((action) => action.id)
];

const textFor = (workflow: WorkflowMap["workflows"][number] | undefined): string =>
  JSON.stringify(workflow ?? {});
