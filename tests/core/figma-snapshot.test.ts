import { describe, expect, it } from "vitest";
import {
  createSelectionSnapshotFromNodes,
  extractDesignTokensFromSnapshot
} from "@core/index";

describe("Figma selection snapshots", () => {
  it("captures fills and resolved bound variables from Figma-like nodes", () => {
    const snapshot = createSelectionSnapshotFromNodes(
      [
        {
          id: "1:1",
          name: "Primary CTA",
          type: "FRAME",
          fills: [
            {
              type: "SOLID",
              color: { r: 0.1, g: 0.2, b: 0.3 },
              opacity: 0.75
            }
          ],
          boundVariables: {
            fills: [{ type: "VARIABLE_ALIAS", id: "VariableID:color.primary" }],
            itemSpacing: { type: "VARIABLE_ALIAS", id: "VariableID:space.200" }
          }
        }
      ] as unknown as readonly SceneNode[],
      {
        resolveVariableName: (id) =>
          ({
            "VariableID:color.primary": "Color/Primary",
            "VariableID:space.200": "Space/200"
          })[id]
      }
    );

    expect(snapshot.nodes[0]).toMatchObject({
      fills: [
        {
          type: "SOLID",
          color: { r: 0.1, g: 0.2, b: 0.3, a: 0.75 }
        }
      ],
      boundVariables: {
        fills: ["Color/Primary"],
        itemSpacing: "Space/200"
      }
    });
  });

  it("extracts design tokens from bound variables and paint fills", () => {
    const tokens = extractDesignTokensFromSnapshot({
      selectedNodeIds: ["1:1"],
      nodes: [
        {
          id: "1:1",
          name: "Primary CTA",
          type: "FRAME",
          fills: [
            {
              type: "SOLID",
              color: { r: 0.1, g: 0.2, b: 0.3, a: 0.75 }
            }
          ],
          boundVariables: {
            fills: ["Color/Primary"],
            itemSpacing: "Space/200"
          }
        }
      ]
    });

    expect(tokens).toEqual({
      "Primary CTA.fills": "Color/Primary",
      "Primary CTA.itemSpacing": "Space/200",
      "Primary CTA.fill.1": "rgba(26, 51, 77, 0.75)"
    });
  });

  it("captures serializable component properties from Figma instances", () => {
    const snapshot = createSelectionSnapshotFromNodes([
      {
        id: "1:1",
        name: "Primary Button",
        type: "INSTANCE",
        componentProperties: {
          Variant: { type: "VARIANT", value: "Primary" },
          Disabled: { type: "BOOLEAN", value: false },
          Label: { type: "TEXT", value: "Submit order" }
        }
      }
    ] as unknown as readonly SceneNode[]);

    expect(snapshot.nodes[0]).toMatchObject({
      componentProperties: {
        Variant: { type: "VARIANT", value: "Primary" },
        Disabled: { type: "BOOLEAN", value: false },
        Label: { type: "TEXT", value: "Submit order" }
      }
    });
  });

  it("captures constraints and resizing metadata from Figma-like nodes", () => {
    const snapshot = createSelectionSnapshotFromNodes([
      {
        id: "1:1",
        name: "Responsive Panel",
        type: "FRAME",
        constraints: { horizontal: "SCALE", vertical: "TOP" },
        layoutSizingHorizontal: "FILL",
        layoutSizingVertical: "HUG",
        layoutGrow: 1,
        layoutAlign: "STRETCH",
        layoutPositioning: "AUTO"
      }
    ] as unknown as readonly SceneNode[]);

    expect(snapshot.nodes[0]).toMatchObject({
      constraints: { horizontal: "SCALE", vertical: "TOP" },
      layoutSizingHorizontal: "FILL",
      layoutSizingVertical: "HUG",
      layoutGrow: 1,
      layoutAlign: "STRETCH",
      layoutPositioning: "AUTO"
    });
  });
});
