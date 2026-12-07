import { describe, expect, it, vi } from "vitest";
import type { DesignAst } from "@core/design/DesignAst";
import type { PluginBridgeClient } from "@core/plugin-bridge/PluginBridge";
import { implementationComparisonQueryOptions, implementationWorkbenchQueryOptions } from "@modules/implementation-intake/UI/implementationIntakeQueryOptions";

describe("comparison uses the actual selected design", () => {
  it.each([implementationComparisonQueryOptions, implementationWorkbenchQueryOptions])("resolves current design when the plugin shell supplies no AST", async (optionsFor) => {
    const designAst: DesignAst = { sourceNodeIds: ["selected-frame"], roots: [], warnings: [] };
    const send = vi.fn(async (message: { type: string }) => message.type === "codegen.getDesignAst" ? designAst : {});
    const options = optionsFor({ send } as unknown as PluginBridgeClient, undefined as unknown as DesignAst, "<Button />", "jsx", "source");
    await (options.queryFn as () => Promise<unknown>)();
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ type: "codegen.getDesignAst" }));
    expect(send).toHaveBeenLastCalledWith(expect.objectContaining({ designAst }));
  });

  it("does not reuse comparisons from a different supplied selection", () => {
    const bridge = {} as PluginBridgeClient;
    const first = implementationComparisonQueryOptions(bridge, { sourceNodeIds: ["a"], roots: [], warnings: [] }, "same source", "jsx", "source");
    const second = implementationComparisonQueryOptions(bridge, { sourceNodeIds: ["b"], roots: [], warnings: [] }, "same source", "jsx", "source");
    expect(first.queryKey).not.toEqual(second.queryKey);
  });
});
