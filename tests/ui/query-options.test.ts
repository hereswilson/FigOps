import { describe, expect, it, vi } from "vitest";
import type { PluginBridgeClient } from "@core/plugin-bridge/PluginBridge";
import { figOpsQueryKeys } from "@core/ui/queryKeys";
import type { DesignAst } from "@modules/code-generation";
import {
  codegenActiveSettingsQueryOptions,
  handoffPreparationQueryOptions
} from "@modules/code-generation/UI/codeGenerationQueryOptions";
import {
  implementationComparisonQueryOptions,
  implementationWorkbenchQueryOptions,
  implementationSourceFingerprint
} from "@modules/implementation-intake/UI/implementationIntakeQueryOptions";
import { createDefaultSettings } from "@modules/settings-management";
import { buildSettingsPanelReadModel } from "@modules/settings-management/Application/SettingsReadModel";
import {
  settingsConnectionDiagnosticsQueryOptions,
  settingsPanelQueryOptions
} from "@modules/settings-management/UI/settingsQueryOptions";
import { taskPanelQueryOptions, sprintCoverageQueryOptions } from "@modules/task-management/UI/taskQueryOptions";
import { captureOverlayQueryOptions } from "@modules/visual-qa/UI/visualQaQueryOptions";
import {
  workflowLinkedTaskQueryOptions,
  workflowOutboxQueryOptions,
  workflowSelectionQueryOptions
} from "@app/workflowQueryOptions";

const createBridge = (responseByType: Record<string, unknown>): PluginBridgeClient => ({
  publish: vi.fn(),
  send: vi.fn(async <TResponse,>(message: { readonly type: string }): Promise<TResponse> => {
    return responseByType[message.type] as TResponse;
  }) as unknown as PluginBridgeClient["send"]
});

const runQueryFn = <TResponse,>(
  queryFn: unknown
): Promise<TResponse> => {
  if (typeof queryFn !== "function") {
    throw new Error("Expected query option to define queryFn.");
  }

  return (queryFn as (context: unknown) => Promise<TResponse>)({
    signal: new AbortController().signal
  });
};

const resolvePlaceholderData = <TResponse,>(placeholderData: unknown): TResponse => {
  if (typeof placeholderData !== "function") {
    return placeholderData as TResponse;
  }

  return (placeholderData as () => TResponse)();
};

describe("TanStack Query option factories", () => {
  it("builds the settings panel query contract in the settings UI layer", async () => {
    const settings = createDefaultSettings();
    const readModel = buildSettingsPanelReadModel(settings);
    const bridge = createBridge({
      "settings.getSettingsPanelReadModel": readModel
    });

    const options = settingsPanelQueryOptions(bridge);

    expect(options.queryKey).toEqual(figOpsQueryKeys.settings.panel);
    expect(resolvePlaceholderData(options.placeholderData)).toEqual(readModel);
    await expect(runQueryFn(options.queryFn)).resolves.toEqual(readModel);
    expect(bridge.send).toHaveBeenCalledWith(
      expect.objectContaining({ type: "settings.getSettingsPanelReadModel" })
    );
  });

  it("builds disabled settings diagnostics queries with explicit diagnostic targets", async () => {
    const settings = createDefaultSettings();
    const diagnostics = {
      provider: "github",
      providerLabel: "GitHub",
      ready: true,
      checks: [],
      capabilities: []
    };
    const bridge = createBridge({
      "settings.runConnectionDiagnostics": diagnostics
    });

    const options = settingsConnectionDiagnosticsQueryOptions(
      bridge,
      settings,
      "sourceControl"
    );

    expect(options.queryKey).toEqual(figOpsQueryKeys.settings.diagnostics("sourceControl"));
    expect(options.enabled).toBe(false);
    await expect(runQueryFn(options.queryFn)).resolves.toEqual(diagnostics);
    expect(bridge.send).toHaveBeenCalledWith(
      expect.objectContaining({
        settings,
        target: "sourceControl",
        type: "settings.runConnectionDiagnostics"
      })
    );
  });

  it("builds enabled task panel and sprint coverage queries from task inputs", async () => {
    const taskReadModel = {
      item: { id: "123" },
      developmentFeed: { itemId: "123", pullRequests: [], commits: [], branches: [] },
      acceptanceCriteria: { label: "Acceptance Criteria", isEmpty: true },
      developmentStatus: { pullRequestBadges: [], commitMessages: [], branchNames: [] }
    };
    const coverage = {
      sprintName: "Sprint 12",
      linkedItems: 4,
      unlinkedItems: 1,
      coveragePercent: 80
    };
    const bridge = createBridge({
      "task.getTaskPanelReadModel": taskReadModel,
      "task.getSprintCoverage": coverage
    });

    const taskOptions = taskPanelQueryOptions(bridge, "123");
    const coverageOptions = sprintCoverageQueryOptions(bridge, "Sprint 12");

    expect(taskOptions.queryKey).toEqual(figOpsQueryKeys.task.panel("123"));
    expect(taskOptions.enabled).toBe(true);
    await expect(runQueryFn(taskOptions.queryFn)).resolves.toEqual(taskReadModel);
    expect(bridge.send).toHaveBeenCalledWith(
      expect.objectContaining({ itemId: "123", type: "task.getTaskPanelReadModel" })
    );

    expect(coverageOptions.queryKey).toEqual(figOpsQueryKeys.task.sprintCoverage("Sprint 12"));
    expect(coverageOptions.enabled).toBe(true);
    await expect(runQueryFn(coverageOptions.queryFn)).resolves.toEqual(coverage);
    expect(bridge.send).toHaveBeenCalledWith(
      expect.objectContaining({ sprintName: "Sprint 12", type: "task.getSprintCoverage" })
    );
  });

  it("keeps empty task inputs disabled while preserving stable query keys", () => {
    const bridge = createBridge({});

    expect(taskPanelQueryOptions(bridge, null)).toMatchObject({
      enabled: false,
      queryKey: figOpsQueryKeys.task.panel("")
    });
    expect(sprintCoverageQueryOptions(bridge, null)).toMatchObject({
      enabled: false,
      queryKey: figOpsQueryKeys.task.sprintCoverage("")
    });
  });

  it("builds Visual QA overlay capture queries for Figma snapshot state", async () => {
    const overlay = {
      imageDataUrl: "data:image/png;base64,abc",
      opacity: 0.5,
      position: { x: 0, y: 0 }
    };
    const bridge = createBridge({
      "visualQa.captureOverlay": overlay
    });

    const options = captureOverlayQueryOptions(bridge);

    expect(options.queryKey).toEqual(figOpsQueryKeys.visualQa.overlay);
    expect(options.enabled).toBe(false);
    await expect(runQueryFn(options.queryFn)).resolves.toEqual(overlay);
    expect(bridge.send).toHaveBeenCalledWith(
      expect.objectContaining({ type: "visualQa.captureOverlay" })
    );
  });

  it("builds Code Generation settings and handoff-preparation queries in the codegen UI layer", async () => {
    const settings = {
      ...createDefaultSettings(),
      defaultFramework: "vue"
    };
    const handoffPreparation = {
      snippet: { framework: "vue", code: "<template />", fileExtension: ".vue", imports: [] }
    };
    const bridge = createBridge({
      "settings.getActiveSettings": settings,
      "codegen.getHandoffPreparation": handoffPreparation
    });

    const settingsOptions = codegenActiveSettingsQueryOptions(bridge);
    const handoffOptions = handoffPreparationQueryOptions(bridge, "vue");

    expect(settingsOptions.queryKey).toEqual(figOpsQueryKeys.settings.active);
    await expect(runQueryFn(settingsOptions.queryFn)).resolves.toEqual(settings);
    expect(handoffOptions.queryKey).toEqual(
      figOpsQueryKeys.codegen.handoffPreparation("vue")
    );
    expect(handoffOptions.enabled).toBe(false);
    await expect(runQueryFn(handoffOptions.queryFn)).resolves.toEqual(handoffPreparation);
    expect(bridge.send).toHaveBeenCalledWith(
      expect.objectContaining({ framework: "vue", type: "codegen.getHandoffPreparation" })
    );
  });

  it("builds implementation workbench queries without putting raw source in the query key", async () => {
    const designAst: DesignAst = {
      roots: [],
      sourceNodeIds: ["frame"],
      warnings: []
    };
    const source = '<Button token="do-not-cache-raw-source-in-the-key" />';
    const readModel = {
      workbench: { suggestions: [] },
      playground: [],
      responsivePackage: {
        packageName: "Checkout",
        frames: [],
        missingBreakpoints: []
      }
    };
    const bridge = createBridge({
      "implementationIntake.getComponentWorkbench": readModel
    });

    const options = implementationWorkbenchQueryOptions(
      bridge,
      designAst,
      source,
      "jsx",
      "ui-source"
    );

    expect(options.queryKey).toEqual(
      [...figOpsQueryKeys.implementationIntake.workbench(
        "jsx",
        implementationSourceFingerprint(source)
      ), "ui-source", implementationSourceFingerprint(JSON.stringify(designAst))]
    );
    expect(JSON.stringify(options.queryKey)).not.toContain(source);
    expect(options.enabled).toBe(false);
    await expect(runQueryFn(options.queryFn)).resolves.toEqual(readModel);
    expect(bridge.send).toHaveBeenCalledWith(
      expect.objectContaining({
        source,
        sourceKind: "jsx",
        type: "implementationIntake.getComponentWorkbench"
      })
    );
  });

  it("builds workflow-shell outbox queries from the app composition layer", async () => {
    const outbox = {
      entries: [],
      hasQueuedWrites: false,
      openPluginToSyncMessage: "Open the plugin to sync."
    };
    const bridge = createBridge({
      "task.getOutboxReadModel": outbox
    });

    const options = workflowOutboxQueryOptions(bridge);

    expect(options.queryKey).toEqual(figOpsQueryKeys.task.outbox);
    await expect(runQueryFn(options.queryFn)).resolves.toEqual(outbox);
    expect(bridge.send).toHaveBeenCalledWith(
      expect.objectContaining({ type: "task.getOutboxReadModel" })
    );
  });

  it("builds workflow home selection and linked-task queries from app composition", async () => {
    const selection = {
      selectedNodeIds: ["frame-1"],
      nodes: [{ id: "frame-1", name: "Checkout Desktop", type: "FRAME" }]
    };
    const linkedTask = {
      id: "42",
      key: "UX-42",
      title: "Checkout form"
    };
    const bridge = createBridge({
      "codegen.getSelectionSnapshot": selection,
      "task.getLinkedTask": linkedTask
    });

    const selectionOptions = workflowSelectionQueryOptions(bridge);
    const linkedTaskOptions = workflowLinkedTaskQueryOptions(bridge, "frame-1");

    expect(selectionOptions.queryKey).toEqual(figOpsQueryKeys.codegen.selection);
    await expect(runQueryFn(selectionOptions.queryFn)).resolves.toEqual(selection);
    expect(linkedTaskOptions.queryKey).toEqual(figOpsQueryKeys.task.linkedTask("frame-1"));
    expect(linkedTaskOptions.enabled).toBe(true);
    await expect(runQueryFn(linkedTaskOptions.queryFn)).resolves.toEqual(linkedTask);
    expect(bridge.send).toHaveBeenCalledWith(
      expect.objectContaining({ type: "codegen.getSelectionSnapshot" })
    );
    expect(bridge.send).toHaveBeenCalledWith(
      expect.objectContaining({
        selectedNodeId: "frame-1",
        type: "task.getLinkedTask"
      })
    );
  });

  it("keeps linked-task reads disabled until Home has a selected node", () => {
    const bridge = createBridge({});

    expect(workflowLinkedTaskQueryOptions(bridge, null)).toMatchObject({
      enabled: false,
      queryKey: figOpsQueryKeys.task.linkedTask("")
    });
  });

  it("fingerprints implementation source without storing raw code in query keys", async () => {
    const designAst: DesignAst = {
      roots: [],
      sourceNodeIds: ["1:2"],
      warnings: []
    };
    const source = '<Button token="should-not-live-in-query-key" />';
    const result = {
      sourceId: "ui-source",
      differences: []
    };
    const bridge = createBridge({
      "implementationIntake.compareImplementation": result
    });

    const options = implementationComparisonQueryOptions(
      bridge,
      designAst,
      source,
      "jsx",
      "ui-source"
    );

    expect(options.queryKey).toEqual(
      [...figOpsQueryKeys.implementationIntake.comparison(
        "jsx",
        implementationSourceFingerprint(source)
      ), "ui-source", implementationSourceFingerprint(JSON.stringify(designAst))]
    );
    expect(JSON.stringify(options.queryKey)).not.toContain(source);
    expect(options.enabled).toBe(false);
    await expect(runQueryFn(options.queryFn)).resolves.toEqual(result);
    expect(bridge.send).toHaveBeenCalledWith(
      expect.objectContaining({
        source,
        sourceKind: "jsx",
        type: "implementationIntake.compareImplementation"
      })
    );
  });
});
