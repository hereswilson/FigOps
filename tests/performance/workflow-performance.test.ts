import { afterAll, describe, expect, it, vi } from "vitest";
import { Mediator } from "@core/messaging/Mediator";
import type { SelectionSnapshot } from "@core/figma/SelectionSnapshot";
import {
  DefaultCompilerFactory,
  GenerateSnippetHandler,
  GenerateSnippetQuery
} from "@modules/code-generation";
import {
  createDefaultSettings,
  GetSettingsPanelReadModelHandler,
  SettingsMessageTypes
} from "@modules/settings-management";
import {
  GetTaskPanelReadModelHandler,
  InMemoryTaskWriter,
  MockSourceControlReader,
  StaticTaskProviderRegistry,
  createDefaultCapabilities,
  type ITaskTrackerReader
} from "@modules/task-management";
import {
  ComponentTagImplementationParser,
  CompareImplementationHandler,
  CompareImplementationQuery
} from "@modules/implementation-intake";
import {
  CompareVisualSnapshotsHandler,
  CompareVisualSnapshotsQuery
} from "@modules/visual-qa";
import { InMemoryStorageProvider } from "@core/storage/InMemoryStorageProvider";
import { ClientStorageSettingsRepository } from "@modules/settings-management";
import {
  expectTailLatencyWithinBudget,
  measureTailLatency
} from "./latencyBudget";
import {
  formatPerformanceReport,
  recordPerformanceEntry,
  writePerformanceReport
} from "./performanceReport";

describe("workflow performance diagnostics", () => {
  afterAll(() => {
    writePerformanceReport(recordedWorkflowEntries, {
      directory: "reports/performance",
      basename: "workflow-latest"
    });
  });

  it("measures plugin boot settings read-model workflow", async () => {
    const repository = new ClientStorageSettingsRepository(new InMemoryStorageProvider());
    await repository.save(createDefaultSettings());
    const handler = new GetSettingsPanelReadModelHandler(repository, { publish: vi.fn() } as any);

    const metrics = await measureTailLatency(
      async () => {
        const model = await handler.handle({ type: "settings.getSettingsPanelReadModel" });
        expect(model.settings.activeIssueTracker).toBe("azure-devops");
      },
      { samples: 35, warmup: 6 }
    );

    record("Plugin boot settings read model", "Workflow", metrics, { p50Ms: 12, p95Ms: 15, p99Ms: 30 });
    expectTailLatencyWithinBudget(metrics, { p50Ms: 12, p95Ms: 15, p99Ms: 30 });
  });

  it("measures task panel read model with source-control feed merge", async () => {
    const reader: ITaskTrackerReader = {
      fetchTrackedItem: vi.fn(async (request) => ({
        provider: request.connection.provider,
        id: request.itemId,
        key: request.itemId,
        title: "Checkout",
        state: "Active",
        comments: [],
        pullRequests: [],
        commits: [],
        branches: [],
        links: [],
        capabilities: createDefaultCapabilities()
      })),
      getSprintCoverage: vi.fn()
    };
    const sourceControl = new MockSourceControlReader();
    const registry = new StaticTaskProviderRegistry({
      asana: { reader, writer: new InMemoryTaskWriter(), sourceControl: new MockSourceControlReader() },
      github: { reader, writer: new InMemoryTaskWriter(), sourceControl }
    });
    const handler = new GetTaskPanelReadModelHandler(
      {
        resolve: async () => ({ provider: "asana", profile: { token: "asana-token" } }),
        resolveSourceControl: async () => ({
          provider: "github",
          profile: { token: "github-token", repository: "figops/app" }
        })
      },
      registry
    );

    const metrics = await measureTailLatency(
      async () => {
        const model = await handler.handle({
          type: "task.getTaskPanelReadModel",
          itemId: "ASANA-42"
        });
        expect(model.item.id).toBe("ASANA-42");
      },
      { samples: 30, warmup: 5 }
    );

    record("Task panel read model with development feed", "Workflow", metrics, { p50Ms: 15, p95Ms: 20, p99Ms: 40 });
    expectTailLatencyWithinBudget(metrics, { p50Ms: 15, p95Ms: 20, p99Ms: 40 });
  });

  it("measures large-selection snippet generation workflow", async () => {
    const snapshot = workflowSnapshot(160);
    const mediator = new Mediator();
    mediator.registerRequest(SettingsMessageTypes.getActiveSettings, async () => ({
      ...createDefaultSettings(),
      defaultFramework: "reactJsx"
    }));
    const handler = new GenerateSnippetHandler(
      mediator,
      { getCurrentSelection: async () => snapshot },
      {
        getComponentMap: async () => ({
          entries: [
            {
              figmaComponentName: "Primary Button",
              targetComponentName: "SecureButton",
              framework: "reactJsx",
              defaultProps: {
                accessToken: "ghp_WORKFLOW_SECRET_TOKEN",
                href: "https://example.test/callback?token=workflow-secret-token",
                label: "<script>workflow()</script>"
              },
              imports: [
                'import { SecureButton } from "@/components/SecureButton?token=workflow-secret-token";'
              ]
            }
          ]
        })
      },
      new DefaultCompilerFactory()
    );
    let generatedText = "";

    const metrics = await measureTailLatency(
      async () => {
        const snippet = await handler.handle(new GenerateSnippetQuery("reactJsx", snapshot));
        generatedText = [snippet.code, ...snippet.imports].join("\n");
        expect(snippet.framework).toBe("reactJsx");
        expect(generatedText).not.toContain("ghp_WORKFLOW_SECRET_TOKEN");
        expect(generatedText).not.toContain("workflow-secret-token");
        expect(generatedText).not.toContain("<script>");
        expect(snippet.code).toContain("accessToken=\"[redacted]\"");
        expect(snippet.code).toContain("label=\"&lt;script&gt;workflow()&lt;/script&gt;\"");
      },
      { samples: 30, warmup: 5 }
    );

    record("Large selection snippet generation", "Workflow", metrics, { p50Ms: 25, p95Ms: 35, p99Ms: 70 });
    expectTailLatencyWithinBudget(metrics, { p50Ms: 25, p95Ms: 35, p99Ms: 70 });
  });

  it("measures implementation intake compare workflow", async () => {
    const handler = new CompareImplementationHandler(new ComponentTagImplementationParser());
    const designAst = {
      sourceNodeIds: ["button-1"],
      warnings: [],
      roots: [
        {
          id: "button-1",
          kind: "component" as const,
          name: "Primary Button",
          sourceType: "INSTANCE",
          tokens: [],
          children: [],
          component: {
            figmaComponentName: "Primary Button",
            targetComponentName: "BaseButton",
            variants: [{ name: "Variant", value: "Primary" }]
          }
        }
      ]
    };

    const metrics = await measureTailLatency(
      async () => {
        const result = await handler.handle(
          new CompareImplementationQuery(
            designAst,
            '<BaseButton variant="Secondary" disabled={false} label="Submit order" />',
            "jsx",
            "workflow-source"
          )
        );
        expect(result.differences).toHaveLength(1);
      },
      { samples: 35, warmup: 6 }
    );

    record("Implementation intake compare", "Workflow", metrics, { p50Ms: 12, p95Ms: 15, p99Ms: 30 });
    expectTailLatencyWithinBudget(metrics, { p50Ms: 12, p95Ms: 15, p99Ms: 30 });
  });

  it("measures visual QA snapshot comparison workflow", async () => {
    const handler = new CompareVisualSnapshotsHandler();
    const baseline = pixelBuffer(128, 128);
    const candidate = pixelBuffer(128, 128, 9);

    const metrics = await measureTailLatency(
      async () => {
        const result = await handler.handle(new CompareVisualSnapshotsQuery(baseline, candidate, 0.04, 15));
        expect(result.passes).toBe(true);
      },
      { samples: 30, warmup: 5 }
    );

    record("Visual QA snapshot comparison", "Workflow", metrics, { p50Ms: 14, p95Ms: 18, p99Ms: 36 });
    expectTailLatencyWithinBudget(metrics, { p50Ms: 14, p95Ms: 18, p99Ms: 36 });
  });

  it("produces a ranked workflow diagnostics report", () => {
    const report = formatPerformanceReport(recordedWorkflowEntries);

    expect(recordedWorkflowEntries).toHaveLength(5);
    expect(report).toContain("Large selection snippet generation");
    expect(report).toContain("Task panel read model with development feed");
    expect(report).toContain("Visual QA snapshot comparison");
  });
});

const recordedWorkflowEntries = [] as ReturnType<typeof recordPerformanceEntry>[];

const record = (
  name: string,
  layer: string,
  metrics: Parameters<typeof recordPerformanceEntry>[0]["metrics"],
  budget: Parameters<typeof recordPerformanceEntry>[0]["budget"]
) => {
  const entry = recordPerformanceEntry({
    name,
    layer,
    kind: "diagnostic",
    metrics,
    budget
  });
  recordedWorkflowEntries.push(entry);
};

const workflowSnapshot = (childCount: number): SelectionSnapshot => ({
  selectedNodeIds: ["root"],
  nodes: [
    {
      id: "root",
        name: "Checkout Workflow",
        type: "FRAME",
        children: Array.from({ length: childCount }, (_, index) => ({
          id: `workflow-${index}`,
          name: index % 4 === 0 ? "Primary Button" : `Checkout Label ${index}`,
          type: index % 4 === 0 ? "INSTANCE" : "TEXT",
          componentName: index % 4 === 0 ? "Primary Button" : undefined,
          text:
            index % 4 === 0
              ? undefined
              : index % 11 === 0
                ? `Field ${index} token=workflow-secret-token <script>workflow()</script>`
                : `Field ${index}`
        }))
      }
    ]
  });

const pixelBuffer = (width: number, height: number, mutationEvery = 0) => {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let index = 0; index < width * height; index += 1) {
    const offset = index * 4;
    const mutated = mutationEvery > 0 && index % mutationEvery === 0;
    data[offset] = mutated ? 120 : 16;
    data[offset + 1] = 64;
    data[offset + 2] = mutated ? 240 : 128;
    data[offset + 3] = 255;
  }

  return { width, height, data };
};
