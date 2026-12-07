import { describe, expect, it } from "vitest";
import type { DesignAst } from "@core/design/DesignAst";
import { InMemoryStorageProvider } from "@core/storage/InMemoryStorageProvider";
import { createDesignComparisonHistory } from "@app/composition/DesignComparisonHistory";

const design = (gap: number): DesignAst => ({
  sourceNodeIds: ["frame"], warnings: [], roots: [{
    id: "frame", name: "Frame", sourceType: "FRAME", kind: "layout", children: [], tokens: [],
    layout: { direction: "row", gap, padding: { top: 0, bottom: 0, left: 0, right: 0 } }
  }]
});

describe("saved design comparison baseline", () => {
  it("rejects selections it cannot persist and reload within the supported bounds", async () => {
    const history = createDesignComparisonHistory({ storage: new InMemoryStorageProvider() });
    await expect(history.save({ ...design(8), sourceNodeIds: Array.from({ length: 501 }, (_, index) => String(index)) })).rejects.toThrow(/limit/i);
  });
  it("does not expose credential-shaped token values in comparison notes", async () => {
    const history = createDesignComparisonHistory({ storage: new InMemoryStorageProvider() });
    await history.save(design(8));
    const current = { ...design(8), roots: [{ ...design(8).roots[0], tokens: [{ property: "fills", name: "Bearer secret-token-for-test" }] }] };
    expect(JSON.stringify(await history.compare(current))).not.toContain("secret-token-for-test");
  });
  it("compares layout changes on component instances as well as frames", async () => {
    const componentDesign = (gap: number): DesignAst => ({
      ...design(gap), roots: [{ ...design(gap).roots[0], kind: "component", component: { figmaComponentName: "Button" },
        layout: { direction: "row", gap, padding: { top: 0, bottom: 0, left: 0, right: 0 } } }]
    });
    const history = createDesignComparisonHistory({ storage: new InMemoryStorageProvider() });
    await history.save(componentDesign(8));
    expect((await history.compare(componentDesign(16))).groups).toEqual([{ kind: "layout", changes: [{ path: "Frame.layout.gap", before: 8, after: 16 }] }]);
  });
  it("survives reopen and compares actual before/after values without replacing the baseline on read", async () => {
    const storage = new InMemoryStorageProvider();
    await createDesignComparisonHistory({ storage }).save(design(8));
    const reopened = createDesignComparisonHistory({ storage });
    expect(await reopened.compare(design(8))).toMatchObject({ changed: false, groups: [] });
    const result = await reopened.compare(design(16));
    expect(result.groups).toEqual([{ kind: "layout", changes: [{ path: "Frame.layout.gap", before: 8, after: 16 }] }]);
    expect(await reopened.compare(design(16))).toEqual(result);
  });

  it("does not compare unrelated selections", async () => {
    const history = createDesignComparisonHistory({ storage: new InMemoryStorageProvider() });
    await history.save(design(8));
    expect(await history.compare({ ...design(16), sourceNodeIds: ["other-frame"] })).toMatchObject({ handoffId: "", groups: [] });
  });

  it("scopes production baselines to the Figma document instead of reusing node IDs across files", async () => {
    const storage = new InMemoryStorageProvider();
    let raw = "";
    const document = { getPluginData: () => raw, setPluginData: (_key: string, value: string) => { raw = value; } };
    await createDesignComparisonHistory({ storage, document }).save(design(8));
    expect(await createDesignComparisonHistory({ storage, document }).compare(design(16))).toMatchObject({ changed: true });
    expect(await createDesignComparisonHistory({ storage, document: { getPluginData: () => "", setPluginData: () => {} } }).compare(design(16))).toMatchObject({ handoffId: "" });
  });
});
