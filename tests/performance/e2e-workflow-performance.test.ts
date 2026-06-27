import { afterAll, describe, expect, it, vi } from "vitest";
import { registerCodeGenerationComposition } from "@app/composition/CodeGenerationComposition";
import { registerImplementationIntakeComposition } from "@app/composition/ImplementationIntakeComposition";
import { createMediatorRegistration } from "@app/composition/MediatorRegistration";
import { registerSettingsComposition } from "@app/composition/SettingsComposition";
import { registerTaskComposition } from "@app/composition/TaskComposition";
import { registerVisualQaComposition } from "@app/composition/VisualQaComposition";
import type { DesignAst } from "@core/design/DesignAst";
import type { SelectionSnapshot } from "@core/figma/SelectionSnapshot";
import { Mediator } from "@core/messaging/Mediator";
import { InMemoryStorageProvider } from "@core/storage/InMemoryStorageProvider";
import {
  GenerateSnippetQuery,
  GetHandoffPreparationQuery
} from "@modules/code-generation/PublicAPI";
import { GetComponentWorkbenchQuery } from "@modules/implementation-intake/PublicAPI";
import {
  createDefaultSettings,
  type AppSettings
} from "@modules/settings-management/Domain/Settings";
import {
  GetSettingsPanelReadModelQuery,
  RunConnectionDiagnosticsQuery,
  SaveSettingsCommand
} from "@modules/settings-management/PublicAPI";
import {
  GetTaskPanelReadModelQuery,
  type TaskPanelReadModelDto
} from "@modules/task-management/PublicAPI";
import {
  CompareVisualSnapshotsQuery,
  LoadQaTargetCommand,
  SetOverlayOpacityCommand,
  SetOverlayPositionCommand
} from "@modules/visual-qa/PublicAPI";
import {
  expectTailLatencyWithinBudget,
  measureTailLatency
} from "./latencyBudget";
import {
  formatPerformanceReport,
  recordPerformanceEntry,
  writePerformanceReport
} from "./performanceReport";

describe("end-to-end workflow performance diagnostics", () => {
  afterAll(() => {
    writePerformanceReport(recordedE2eWorkflowEntries, {
      directory: "reports/performance",
      basename: "e2e-workflow-latest"
    });
  });

  it("measures setup-to-visual-QA sequencing through app composition", async () => {
    const harness = await createWorkflowHarness();

    const metrics = await measureTailLatency(
      async () => {
        const result = await runWorkflowSequence(harness);

        expect(result.task.item.id).toBe("123");
        expect(result.snippet.framework).toBe("reactJsx");
        expect(result.workbench.playground[0]?.targetComponentName).toBe("BaseButton");
        expect(result.visualDiff.passes).toBe(true);
      },
      { samples: 24, warmup: 4 }
    );

    record("Composition setup/task/codegen/intake/visual QA sequence", metrics, { p50Ms: 68, p95Ms: 90, p99Ms: 150 });
    expectTailLatencyWithinBudget(metrics, { p50Ms: 68, p95Ms: 90, p99Ms: 150 });
  });

  it("formats the composed workflow sequence in the diagnostics report", () => {
    const report = formatPerformanceReport(recordedE2eWorkflowEntries);

    expect(recordedE2eWorkflowEntries).toHaveLength(1);
    expect(report).toContain("Composition setup/task/codegen/intake/visual QA sequence");
    expect(report).toContain("setup wizard, task read model, handoff prep, implementation intake, visual QA");
  });
});

const recordedE2eWorkflowEntries = [] as ReturnType<typeof recordPerformanceEntry>[];

interface WorkflowHarness {
  readonly baseline: ReturnType<typeof pixelBuffer>;
  readonly candidate: ReturnType<typeof pixelBuffer>;
  readonly designAst: DesignAst;
  readonly mediator: Mediator;
  readonly settings: AppSettings;
  readonly snapshot: SelectionSnapshot;
}

const createWorkflowHarness = async (): Promise<WorkflowHarness> => {
  const mediator = new Mediator();
  const registration = createMediatorRegistration(mediator);
  const storage = new InMemoryStorageProvider();

  registerSettingsComposition({
    mediator,
    permissionProbe: {
      probe: vi.fn(async () => ({
        permissions: {
          canReadItems: true,
          canWriteComments: true,
          canPushDesignSpec: true,
          canPushHandoffStatus: true,
          canReadPullRequests: true,
          canReadCommits: true,
          canReadBranches: true,
          canLinkBranches: true
        }
      }))
    },
    registration,
    storage
  });

  const taskServices = registerTaskComposition({
    mediator,
    publishEvent: (event) => mediator.publish(event),
    registration,
    runtime: "memory",
    storage
  });

  registerCodeGenerationComposition({
    mediator,
    registration,
    runtime: "memory"
  });
  registerImplementationIntakeComposition({
    mediator,
    registration
  });
  registerVisualQaComposition({
    mediator,
    onMismatchCommentRequested: taskServices.addMismatchComment,
    registration,
    runtime: "memory"
  });

  const settings = workflowSettings();
  await mediator.send(new SaveSettingsCommand(settings));

  return {
    baseline: pixelBuffer(96, 96),
    candidate: pixelBuffer(96, 96, 24),
    designAst: workflowDesignAst(),
    mediator,
    settings,
    snapshot: workflowSnapshot(64)
  };
};

const runWorkflowSequence = async ({
  baseline,
  candidate,
  designAst,
  mediator,
  settings,
  snapshot
}: WorkflowHarness) => {
  const settingsPanel = await mediator.send(new GetSettingsPanelReadModelQuery());
  expect(settingsPanel.settings.activeIssueTracker).toBe("azure-devops");

  const diagnostics = await mediator.send(new RunConnectionDiagnosticsQuery(settings));
  expect(diagnostics.ready).toBe(true);
  expect(diagnostics.capabilities.find((capability) => capability.capability === "canReadItems")).toEqual(
    expect.objectContaining({ status: "available" })
  );

  const task = await mediator.send(new GetTaskPanelReadModelQuery("123"));
  expectTaskReadModel(task);

  const handoff = await mediator.send(new GetHandoffPreparationQuery("reactJsx", snapshot));
  expect(handoff.readiness.gaps.some((gap) => gap.kind === "component-map")).toBe(false);

  const snippet = await mediator.send(new GenerateSnippetQuery("reactJsx", snapshot));
  const workbench = await mediator.send(
    new GetComponentWorkbenchQuery(
      designAst,
      '<BaseButton variant="Secondary" disabled={false} label="Submit order" />',
      "jsx",
      "checkout-build",
      { "Primary Button": snippet.code }
    )
  );

  await mediator.send(new LoadQaTargetCommand("http://localhost:5000/checkout"));
  await mediator.send(new SetOverlayOpacityCommand(0.64));
  const overlay = await mediator.send(new SetOverlayPositionCommand({ x: 12, y: 18 }));
  expect(overlay).toEqual(expect.objectContaining({ opacity: 0.64, position: { x: 12, y: 18 } }));

  const visualDiff = await mediator.send(
    new CompareVisualSnapshotsQuery(baseline, candidate, 0.04, 8)
  );

  return {
    snippet,
    task,
    visualDiff,
    workbench
  };
};

const expectTaskReadModel = (model: TaskPanelReadModelDto) => {
  expect(model.item.title).toBe("Build checkout form");
  expect(model.acceptanceCriteria.content?.content).toContain("Submit button is disabled");
  expect(model.developmentStatus.pullRequestBadges[0]?.statusLabel).toBe("merged");
};

const record = (
  name: string,
  metrics: Parameters<typeof recordPerformanceEntry>[0]["metrics"],
  budget: Parameters<typeof recordPerformanceEntry>[0]["budget"]
) => {
  recordedE2eWorkflowEntries.push(
    recordPerformanceEntry({
      name,
      layer: "Workflow",
      kind: "diagnostic",
      metrics,
      budget,
      notes: "setup wizard, task read model, handoff prep, implementation intake, visual QA"
    })
  );
};

const workflowSettings = (): AppSettings => ({
  ...createDefaultSettings(),
  activeIssueTracker: "azure-devops",
  activeProvider: "azure-devops",
  activeSourceControl: "azure-devops",
  componentMap: {
    entries: [
      {
        figmaComponentName: "Primary Button",
        targetComponentName: "BaseButton",
        framework: "reactJsx",
        defaultProps: { disabled: false },
        imports: ['import { BaseButton } from "./BaseButton";']
      }
    ]
  },
  credentials: {
    azureDevOps: {
      organization: "figops",
      project: "checkout",
      pat: "test-token",
      repositoryId: "figops-app"
    }
  },
  defaultFramework: "reactJsx"
});

const workflowSnapshot = (childCount: number): SelectionSnapshot => ({
  selectedNodeIds: ["checkout-root"],
  nodes: [
    {
      id: "checkout-root",
      name: "Checkout desktop frame",
      type: "FRAME",
      layoutMode: "VERTICAL",
      itemSpacing: 12,
      paddingTop: 24,
      paddingRight: 24,
      paddingBottom: 24,
      paddingLeft: 24,
      children: Array.from({ length: childCount }, (_, index) =>
        index % 5 === 0
          ? {
              id: `primary-button-${index}`,
              name: "Primary Button",
              type: "INSTANCE",
              componentName: "Primary Button",
              componentProperties: {
                Variant: { type: "VARIANT", value: index % 10 === 0 ? "Primary" : "Secondary" },
                Disabled: { type: "BOOLEAN", value: false }
              },
              boundVariables: {
                fill: "color.action.primary"
              },
              fills: [{ type: "SOLID", color: { r: 0.1, g: 0.2, b: 0.8, a: 1 } }]
            }
          : {
              id: `checkout-copy-${index}`,
              name: `Checkout Label ${index}`,
              type: "TEXT",
              text: `Checkout field ${index}`,
              boundVariables: {
                fill: "color.text.default"
              }
            }
      )
    }
  ]
});

const workflowDesignAst = (): DesignAst => ({
  sourceNodeIds: ["checkout-root", "primary-button-0"],
  warnings: [],
  roots: [
    {
      id: "checkout-root",
      kind: "layout",
      name: "Checkout desktop frame",
      sourceType: "FRAME",
      tokens: [],
      layout: {
        direction: "column",
        gap: 12,
        padding: { top: 24, right: 24, bottom: 24, left: 24 }
      },
      children: [
        {
          id: "primary-button-0",
          kind: "component",
          name: "Primary Button",
          sourceType: "INSTANCE",
          tokens: [
            {
              property: "fill",
              name: "color.action.primary",
              fallbackValue: "#1a33cc"
            }
          ],
          children: [],
          component: {
            figmaComponentName: "Primary Button",
            targetComponentName: "BaseButton",
            framework: "reactJsx",
            defaultProps: { disabled: false },
            variants: [{ name: "Variant", value: "Primary" }]
          }
        }
      ]
    }
  ]
});

const pixelBuffer = (width: number, height: number, mutationEvery = 0) => {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let index = 0; index < width * height; index += 1) {
    const offset = index * 4;
    const mutated = mutationEvery > 0 && index % mutationEvery === 0;
    data[offset] = mutated ? 88 : 24;
    data[offset + 1] = mutated ? 90 : 80;
    data[offset + 2] = mutated ? 180 : 156;
    data[offset + 3] = 255;
  }

  return { width, height, data };
};
