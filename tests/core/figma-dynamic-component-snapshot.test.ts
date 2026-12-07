import { afterEach, describe, expect, it, vi } from "vitest";
import { FigmaCodegenSelectionProvider } from "@modules/code-generation/Infrastructure/FigmaCodegenSelectionProvider";
import { FigmaSelectionSnapshotProvider } from "@modules/task-management/Infrastructure/FigmaCanvasAdapters";
import { buildDesignAst } from "@modules/code-generation/Domain/DesignAst";

afterEach(() => vi.unstubAllGlobals());

describe("dynamic-page component selection", () => {
  it.each([FigmaCodegenSelectionProvider, FigmaSelectionSnapshotProvider])("%s reads component identity asynchronously, including descendants", async (Provider) => {
    const getMainComponentAsync = vi.fn().mockResolvedValue({ name: "Primary Button" });
    const instance = {
      id: "button", name: "Renamed instance", type: "INSTANCE", getMainComponentAsync,
      get mainComponent(): never { throw new Error("mainComponent is unavailable with dynamic-page"); }
    };
    vi.stubGlobal("figma", { currentPage: { selection: [{ id: "frame", name: "Frame", type: "FRAME", children: [instance] }] } });
    const snapshot = await new Provider().getCurrentSelection();
    expect(snapshot.nodes[0].children?.[0].componentName).toBe("Primary Button");
    expect(getMainComponentAsync).toHaveBeenCalledTimes(1);
  });

  it("keeps auto-layout instance identity, properties, and layout together", () => {
    const ast = buildDesignAst({ selectedNodeIds: ["button"], nodes: [{
      id: "button", name: "Renamed", type: "INSTANCE", componentName: "Primary Button",
      layoutMode: "HORIZONTAL", itemSpacing: 8,
      componentProperties: { Disabled: { type: "BOOLEAN", value: true } }
    }] }, { entries: [{ figmaComponentName: "Primary Button", targetComponentName: "Button" }] });
    expect(ast.roots[0]).toMatchObject({
      kind: "component", component: { figmaComponentName: "Primary Button", props: { disabled: true } },
      layout: { direction: "row", gap: 8 }
    });
  });
});
