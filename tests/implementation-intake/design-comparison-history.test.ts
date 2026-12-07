import { describe, expect, it } from "vitest";
import { buildDesignChangeComparisonPreview } from "@modules/implementation-intake/Domain/ComponentMapWorkbench";
import type { DesignAst } from "@core/design/DesignAst";

describe("design comparison evidence", () => {
  it("does not invent prior token values or a reviewed handoff when none was saved", () => {
    const ast: DesignAst = { sourceNodeIds: ["frame"], warnings: [], roots: [{
      id: "frame", name: "Frame", sourceType: "FRAME", kind: "layout", children: [],
      tokens: [{ property: "fills", name: "color.primary" }],
      layout: { direction: "row", gap: 8, padding: { top: 0, bottom: 0, left: 0, right: 0 } }
    }] };
    expect(buildDesignChangeComparisonPreview(ast)).toEqual({
      handoffId: "", changed: false, groups: [], summary: "No saved comparison baseline for this selection."
    });
  });
});
