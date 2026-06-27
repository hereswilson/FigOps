import { describe, expect, it, vi } from "vitest";
import { Mediator } from "@core/messaging/Mediator";
import type { SelectionSnapshot } from "@core/figma/SelectionSnapshot";
import type { ComponentMap } from "@core/codegen/ComponentMap";
import {
  BuildDesignAstUseCase,
  FigmaSelectionSnapshotAstAdapter,
  GenerateSnippetHandler,
  GenerateSnippetQuery,
  type CodegenRequest,
  type GeneratedSnippet
} from "@modules/code-generation";
import { createDefaultSettings, SettingsMessageTypes } from "@modules/settings-management";

const snapshot: SelectionSnapshot = {
  selectedNodeIds: ["frame"],
  nodes: [
    {
      id: "frame",
      name: "Checkout Actions",
      type: "FRAME",
      layoutMode: "HORIZONTAL",
      itemSpacing: 16,
      children: [{ id: "button", name: "Primary Button", type: "INSTANCE", componentName: "Primary Button" }]
    }
  ]
};

const componentMap: ComponentMap = {
  entries: [
    {
      figmaComponentName: "Primary Button",
      targetComponentName: "BaseButton",
      framework: "reactJsx"
    }
  ]
};

describe("code-generation design model application flow", () => {
  it("builds a normalized design AST from the current selection and component map", async () => {
    const selectionProvider = {
      getCurrentSelection: vi.fn(async () => snapshot)
    };
    const componentMapProvider = {
      getComponentMap: vi.fn(async () => componentMap)
    };
    const useCase = new BuildDesignAstUseCase(
      selectionProvider,
      componentMapProvider,
      new FigmaSelectionSnapshotAstAdapter()
    );

    const ast = await useCase.execute();

    expect(selectionProvider.getCurrentSelection).toHaveBeenCalledTimes(1);
    expect(componentMapProvider.getComponentMap).toHaveBeenCalledTimes(1);
    expect(ast).toMatchObject({
      sourceNodeIds: ["frame"],
      roots: [
        {
          id: "frame",
          kind: "layout",
          layout: { direction: "row", gap: 16 },
          children: [
            {
              id: "button",
              kind: "component",
              component: {
                figmaComponentName: "Primary Button",
                targetComponentName: "BaseButton"
              }
            }
          ]
        }
      ]
    });
  });

  it("passes the same normalized design AST into compiler requests", async () => {
    const mediator = new Mediator();
    mediator.registerRequest(SettingsMessageTypes.getActiveSettings, async () => ({
      ...createDefaultSettings(),
      defaultFramework: "reactJsx"
    }));
    const compile = vi.fn((request: CodegenRequest): GeneratedSnippet => ({
      title: "React JSX",
      language: "TYPESCRIPT",
      code: request.designAst?.roots[0]?.kind ?? "missing-ast",
      framework: request.framework,
      fileExtension: ".tsx",
      imports: [],
      sourceNodeIds: request.designAst?.sourceNodeIds ?? []
    }));
    const handler = new GenerateSnippetHandler(
      mediator,
      { getCurrentSelection: vi.fn(async () => snapshot) },
      { getComponentMap: vi.fn(async () => componentMap) },
      { getCompiler: () => ({ framework: "reactJsx", compile }) },
      new FigmaSelectionSnapshotAstAdapter()
    );

    const generated = await handler.handle(new GenerateSnippetQuery());

    expect(generated).toMatchObject({
      code: "layout",
      sourceNodeIds: ["frame"]
    });
    expect(compile).toHaveBeenCalledTimes(1);
    expect(compile.mock.calls[0][0].designAst?.roots[0]).toMatchObject({
      id: "frame",
      kind: "layout",
      layout: { direction: "row", gap: 16 }
    });
  });
});
