import { readFileSync } from "node:fs";
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import ts from "typescript";
import { describe, expect, it, vi } from "vitest";
import { createFigOpsQueryClient } from "@app/queryClient";
import type { PluginBridgeClient } from "@core/plugin-bridge/PluginBridge";
import { figOpsQueryKeys } from "@core/ui/queryKeys";
import { CodeGenerationPanel } from "@modules/code-generation";
import { ImplementationIntakePanel } from "@modules/implementation-intake";
import { VisualQaPanel } from "@modules/visual-qa";

const read = (path: string) => readFileSync(path, "utf8");

const renderWithClient = (ui: ReactNode, queryClient: QueryClient) =>
  render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);

const mutationsWithoutCachePolicy = (source: string): string[] => {
  const file = ts.createSourceFile("panel.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const helpers = new Map<string, ts.Node>();
  const mutations = new Map<string, ts.ObjectLiteralExpression>();
  const walk = (node: ts.Node, visitor: (node: ts.Node) => void): void => {
    visitor(node);
    ts.forEachChild(node, (child) => walk(child, visitor));
  };
  walk(file, (node) => {
    if (!ts.isVariableDeclaration(node) || !ts.isIdentifier(node.name) || !node.initializer) return;
    helpers.set(node.name.text, node.initializer);
    if (ts.isCallExpression(node.initializer) && node.initializer.expression.getText(file) === "useMutation" && ts.isObjectLiteralExpression(node.initializer.arguments[0])) {
      mutations.set(node.name.text, node.initializer.arguments[0]);
    }
  });
  const hasPolicy = (node: ts.Node, seen = new Set<ts.Node>()): boolean => {
    if (seen.has(node)) return false;
    seen.add(node);
    let found = false;
    walk(node, (child) => {
      // Local preview packages have no query read model to invalidate.
      if (ts.isNewExpression(child) && child.expression.getText(file) === "SaveLocalPreviewHandoffPackageCommand") found = true;
      if (!ts.isCallExpression(child)) return;
      const callee = child.expression;
      if (ts.isPropertyAccessExpression(callee) && ["invalidateQueries", "setQueryData"].includes(callee.name.text)) found = true;
      const name = ts.isPropertyAccessExpression(callee) && ["mutate", "mutateAsync"].includes(callee.name.text) ? callee.expression.getText(file) : callee.getText(file);
      const helper = helpers.get(name);
      if (helper && hasPolicy(helper, seen)) found = true;
    });
    return found;
  };
  return [...mutations].filter(([, options]) => options.properties.some((property) => property.name?.getText(file) === "onSuccess") && !hasPolicy(options)).map(([name]) => name);
};

describe("React Doctor guardrails", () => {
  it.each([
    ["src/modules/code-generation/UI/CodeGenerationPanel.tsx"],
    ["src/modules/implementation-intake/UI/ImplementationIntakePanel.tsx"],
    ["src/modules/visual-qa/UI/VisualQaPanel.tsx"]
  ])("keeps UI mutations paired with explicit cache invalidation in %s", (path) => {
    const source = read(path);
    expect(mutationsWithoutCachePolicy(source)).toEqual([]);
  });

  it("follows delegated cache policies and terminates on cyclic helpers", () => {
    expect(mutationsWithoutCachePolicy(`const save = useMutation({ onSuccess: () => refresh() }); const refresh = () => queryClient.invalidateQueries();`)).toEqual([]);
    expect(mutationsWithoutCachePolicy(`const save = useMutation({ onSuccess: () => first() }); const first = () => second(); const second = () => first();`)).toEqual(["save"]);
    expect(mutationsWithoutCachePolicy(`const save = useMutation({ onSuccess: () => notify() });`)).toEqual(["save"]);
  });

  it("invalidates cached handoff preparation after code analysis", async () => {
    const queryClient = createFigOpsQueryClient();
    const invalidateQueries = vi.spyOn(queryClient, "invalidateQueries");

    renderWithClient(<CodeGenerationPanel bridge={createCodegenBridge()} />, queryClient);
    await waitFor(() => expect(screen.getByLabelText("Framework")).toHaveValue("plainRazor"));
    fireEvent.click(screen.getByRole("button", { name: "Analyze selection" }));

    await screen.findByRole("region", { name: "Handoff preparation" });
    await waitFor(() =>
      expect(invalidateQueries).toHaveBeenCalledWith({
        queryKey: figOpsQueryKeys.codegen.handoffPreparation("plainRazor")
      })
    );
  });

  it("invalidates cached component workbench data after build-map analysis", async () => {
    const queryClient = createFigOpsQueryClient();
    const invalidateQueries = vi.spyOn(queryClient, "invalidateQueries");

    renderWithClient(<ImplementationIntakePanel bridge={createImplementationBridge()} />, queryClient);
    fireEvent.click(screen.getByText("Compare build source"));
    fireEvent.change(screen.getByLabelText("Build source"), {
      target: { value: '<Button label="Pay now" />' }
    });
    fireEvent.click(screen.getByRole("button", { name: "Build Component Map" }));

    await screen.findByRole("region", { name: "Component map suggestions" });
    await waitFor(() =>
      expect(invalidateQueries).toHaveBeenCalledWith({
        queryKey: [...figOpsQueryKeys.implementationIntake.workbench("jsx", expect.any(String)), "ui-source", "current-selection"]
      })
    );
  });

  it("invalidates cached baseline summaries after visual baseline decisions", async () => {
    const queryClient = createFigOpsQueryClient();
    const invalidateQueries = vi.spyOn(queryClient, "invalidateQueries");

    renderWithClient(<VisualQaPanel bridge={createVisualQaBridge()} />, queryClient);
    fireEvent.click(screen.getByRole("button", { name: "Accept Baseline" }));

    await screen.findByRole("region", { name: "Visual baseline approvals" });
    await waitFor(() =>
      expect(invalidateQueries).toHaveBeenCalledWith({
        queryKey: figOpsQueryKeys.visualQa.baselineSummary
      })
    );
  });

  it("keeps React Doctor semantic-role warnings out of source", () => {
    const guardedSources = [
      "src/app/WorkflowShell.tsx",
      "src/modules/code-generation/UI/CodeGenerationPanel.tsx",
      "src/modules/task-management/UI/TaskPanel.tsx",
      "src/modules/visual-qa/UI/VisualQaPanel.tsx"
    ].map((path) => [path, read(path)] as const);

    guardedSources.forEach(([path, source]) => {
      expect(source, `${path} should prefer native progress elements`).not.toContain(
        'role="progressbar"'
      );
      expect(source, `${path} should avoid presentational image roles`).not.toContain(
        'role="img"'
      );
      expect(source, `${path} should prefer native output for status rows`).not.toContain(
        'className="status-row" role="status"'
      );
      expect(source, `${path} should prefer fieldset/legend grouping`).not.toContain(
        'role="group"'
      );
    });
  });

  it("keeps React Doctor hot-path iteration warnings out of source", () => {
    const guardedSources = [
      "apps/api/src/Presentation/ApiRouter.ts",
      "src/modules/task-management/Infrastructure/FigmaCanvasAdapters.ts",
      "src/modules/code-generation/Domain/CompetitiveHandoffFeatures.ts",
      "src/core/platform/ProviderApiContractInventory.ts",
      "src/modules/implementation-intake/Domain/ComponentMapWorkbench.ts",
      "src/modules/task-management/Domain/HandoffLifecycle.ts",
      "src/modules/visual-qa/Domain/VisualBaselineApproval.ts"
    ].map((path) => [path, read(path)] as const);

    guardedSources.forEach(([path, source]) => {
      expect(source, `${path} should avoid chained filter/map passes`).not.toMatch(
        /\.filter\([^)]*\)\s*\.map\(/
      );
      expect(source, `${path} should avoid spread-copy sorting for latest-item lookup`).not.toMatch(
        /\[\.\.\.[^\]]+\]\.sort\(/
      );
    });
  });

  it("keeps current React Doctor UI maintainability findings out of source", () => {
    const visualQaSource = read("src/modules/visual-qa/UI/VisualQaPanel.tsx");
    const visualQaStateCalls = visualQaSource.match(/useState\(/g) ?? [];

    expect(visualQaSource).toContain("useReducer");
    expect(visualQaStateCalls).toHaveLength(0);

    const taskPanelSource = read("src/modules/task-management/UI/TaskPanel.tsx");
    expect(taskPanelSource).toContain("const useTaskPanelController =");
    expect(taskPanelSource).toContain("const controller = useTaskPanelController");
  });
});

const createCodegenBridge = (): PluginBridgeClient => ({
  publish: vi.fn(),
  send: vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
    if (message.type === "settings.getActiveSettings") {
      return { defaultFramework: "plainRazor" } as TResponse;
    }

    if (message.type === "codegen.getHandoffPreparation") {
      return handoffPreparationReadModel() as TResponse;
    }

    return { framework: "plainRazor", code: "<Button />", fileExtension: ".razor", imports: [] } as TResponse;
  }) as unknown as PluginBridgeClient["send"]
});

const createImplementationBridge = (): PluginBridgeClient => ({
  publish: vi.fn(),
  send: vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
    if (message.type === "implementationIntake.getComponentWorkbench") {
      return {
        workbench: {
          suggestions: [
            {
              figmaComponentName: "Primary Button",
              suggestedTargetComponentName: "Button",
              confidence: 0.92,
              reason: "Existing component-map entry matches an implemented component.",
              manualOverride: false
            }
          ],
          diagnostics: []
        },
        playground: [],
        responsivePackage: {
          packageName: "Checkout",
          frames: [],
          missingBreakpoints: ["mobile", "tablet", "desktop", "wide"]
        }
      } as TResponse;
    }

    return { sourceId: "ui-source", differences: [] } as TResponse;
  }) as unknown as PluginBridgeClient["send"]
});

const createVisualQaBridge = (): PluginBridgeClient => ({
  publish: vi.fn(),
  send: vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
    if (message.type === "visualQa.captureOverlay") {
      return {
        imageDataUrl: "",
        opacity: 0.5,
        position: { x: 0, y: 0 }
      } as TResponse;
    }

    if (message.type === "visualQa.getBaselineSummary") {
      return {
        accepted: 1,
        rejected: 0,
        latestStatus: "accepted",
        viewportLabels: ["desktop 1440x900"]
      } as TResponse;
    }

    return {} as TResponse;
  }) as unknown as PluginBridgeClient["send"]
});

const handoffPreparationReadModel = () => ({
  tokenInspection: {
    selectedNodeIds: ["button"],
    summary: {
      totalReferences: 0,
      missingTokenWarnings: 0,
      implementationMismatches: 0
    },
    references: []
  },
  readiness: {
    score: 100,
    coverage: {
      breakpoints: ["desktop"],
      mappedComponents: 1,
      totalComponents: 1,
      taggedInteractiveNodes: 1,
      tokenizedNodes: 1,
      totalTokenWarnings: 0
    },
    gaps: []
  },
  componentContracts: [],
  generationProfile: {
    id: "razor",
    framework: "plainRazor",
    importStyle: "named",
    accessibility: [],
    tokenNaming: "dot"
  },
  snippet: {
    framework: "plainRazor",
    code: "<Button />",
    fileExtension: ".razor",
    imports: []
  },
  publishReview: {
    summary: "Ready.",
    diff: [],
    rawPayload: {},
    providerTarget: { provider: "azure-devops", destination: "123" },
    commitNote: "figops(snippet): review",
    outboxDraft: { operation: "publish-snippet-review", payload: {} }
  },
  artifactBundle: {
    id: "bundle",
    files: []
  },
  deliveryProfile: {
    id: "tokens",
    tokenFile: "tokens.json",
    styleDictionary: {
      transforms: [],
      platforms: []
    }
  },
  tokenSetSummary: {
    handoffScope: "Current selection",
    sets: []
  },
  themeModeCoverage: {
    requiredModes: [],
    coveredModes: [],
    missing: [],
    complete: true
  }
});
