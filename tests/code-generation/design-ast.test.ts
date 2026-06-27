import { describe, expect, it } from "vitest";
import { buildDesignAst } from "@modules/code-generation/Domain/DesignAst";
import type { SelectionSnapshot } from "@core/figma/SelectionSnapshot";

describe("DesignAst", () => {
  it("normalizes a Figma auto-layout snapshot into a stable design tree", () => {
    const snapshot: SelectionSnapshot = {
      selectedNodeIds: ["1:1"],
      nodes: [
        {
          id: "1:1",
          name: "Checkout Actions",
          type: "FRAME",
          layoutMode: "HORIZONTAL",
          itemSpacing: 12,
          paddingTop: 8,
          paddingRight: 16,
          paddingBottom: 8,
          paddingLeft: 16,
          primaryAxisAlignItems: "SPACE_BETWEEN",
          counterAxisAlignItems: "CENTER",
          boundVariables: {
            fills: "Color/Surface/Panel",
            itemSpacing: "Space/300"
          },
          fills: [{ type: "SOLID", color: { r: 0.98, g: 0.98, b: 0.96 } }],
          children: [
            {
              id: "1:2",
              name: "Primary Button",
              type: "INSTANCE",
              componentName: "Primary Button",
              boundVariables: {
                fills: "Color/Action/Primary"
              },
              fills: [{ type: "SOLID", color: { r: 0.1, g: 0.2, b: 0.3 } }],
              children: [{ id: "1:3", name: "Label", type: "TEXT", text: "Submit order" }]
            },
            {
              id: "1:4",
              name: "Secondary note",
              type: "TEXT",
              text: "Esc saves draft"
            }
          ]
        }
      ]
    };

    const ast = buildDesignAst(snapshot, {
      entries: [
        {
          figmaComponentName: "Primary Button",
          targetComponentName: "BaseButton",
          framework: "reactJsx",
          defaultProps: { variant: "primary" }
        }
      ]
    });

    expect(ast).toEqual({
      sourceNodeIds: ["1:1"],
      warnings: [],
      roots: [
        {
          id: "1:1",
          kind: "layout",
          name: "Checkout Actions",
          sourceType: "FRAME",
          layout: {
            direction: "row",
            gap: 12,
            padding: { top: 8, right: 16, bottom: 8, left: 16 },
            primaryAxisAlign: "space-between",
            counterAxisAlign: "center"
          },
          tokens: [
            { property: "fills", name: "Color/Surface/Panel", fallbackValue: "#fafaf5" },
            { property: "itemSpacing", name: "Space/300", fallbackValue: "12" }
          ],
          children: [
            {
              id: "1:2",
              kind: "component",
              name: "Primary Button",
              sourceType: "INSTANCE",
              component: {
                figmaComponentName: "Primary Button",
                targetComponentName: "BaseButton",
                framework: "reactJsx",
                defaultProps: { variant: "primary" }
              },
              tokens: [
                { property: "fills", name: "Color/Action/Primary", fallbackValue: "#1a334d" }
              ],
              children: [
                {
                  id: "1:3",
                  kind: "text",
                  name: "Label",
                  sourceType: "TEXT",
                  text: { content: "Submit order" },
                  tokens: [],
                  children: []
                }
              ]
            },
            {
              id: "1:4",
              kind: "text",
              name: "Secondary note",
              sourceType: "TEXT",
              text: { content: "Esc saves draft" },
              tokens: [],
              children: []
            }
          ]
        }
      ]
    });
  });

  it("emits deterministic warnings for generation risks", () => {
    const snapshot: SelectionSnapshot = {
      selectedNodeIds: ["1:1"],
      nodes: [
        {
          id: "1:1",
          name: "Loose Hero",
          type: "FRAME",
          fills: [{ type: "SOLID", color: { r: 1, g: 1, b: 1 } }],
          children: [
            {
              id: "1:2",
              name: "Headline",
              type: "TEXT",
              text: "Checkout",
              fills: [{ type: "SOLID", color: { r: 0.1, g: 0.1, b: 0.1 } }]
            },
            {
              id: "1:3",
              name: "Legacy Button",
              type: "INSTANCE",
              componentName: "Legacy Button",
              componentProperties: {
                Mode: { type: "UNSUPPORTED", value: "experimental" }
              }
            }
          ]
        }
      ]
    };

    expect(buildDesignAst(snapshot, { entries: [] }).warnings).toEqual([
      {
        nodeId: "1:2",
        kind: "missing-token",
        message: "Headline has visible styling without a bound design token."
      },
      {
        nodeId: "1:3",
        kind: "unmapped-component",
        message: "Legacy Button is not mapped in the component dictionary."
      },
      {
        nodeId: "1:3",
        kind: "unsupported-variant",
        message: "Legacy Button uses unsupported component property type UNSUPPORTED for Mode."
      },
      {
        nodeId: "1:1",
        kind: "missing-token",
        message: "Loose Hero has visible styling without a bound design token."
      },
      {
        nodeId: "1:1",
        kind: "ambiguous-layout",
        message: "Loose Hero has multiple children but no Figma auto-layout direction."
      }
    ]);
  });

  it("captures component variants, props, and interaction states", () => {
    const ast = buildDesignAst(
      {
        selectedNodeIds: ["1:1"],
        nodes: [
          {
            id: "1:1",
            name: "Primary Button",
            type: "INSTANCE",
            componentName: "Primary Button",
            componentProperties: {
              Variant: { type: "VARIANT", value: "Primary" },
              Size: { type: "VARIANT", value: "Large" },
              State: { type: "VARIANT", value: "Default" },
              Disabled: { type: "BOOLEAN", value: false },
              Label: { type: "TEXT", value: "Submit order" }
            }
          }
        ]
      },
      {
        entries: [
          {
            figmaComponentName: "Primary Button",
            targetComponentName: "BaseButton",
            framework: "reactJsx",
            defaultProps: { variant: "secondary", tone: "neutral" }
          }
        ]
      }
    );

    expect(ast.roots[0]).toMatchObject({
      kind: "component",
      component: {
        figmaComponentName: "Primary Button",
        targetComponentName: "BaseButton",
        framework: "reactJsx",
        defaultProps: { variant: "secondary", tone: "neutral" },
        props: {
          disabled: false,
          label: "Submit order"
        },
        variants: [
          { name: "Variant", value: "Primary" },
          { name: "Size", value: "Large" }
        ],
        states: [
          { name: "State", value: "Default" },
          { name: "Disabled", value: false }
        ]
      }
    });
  });

  it("preserves Figma grid layout mode from newer plugin typings", () => {
    const ast = buildDesignAst(
      {
        selectedNodeIds: ["1:1"],
        nodes: [
          {
            id: "1:1",
            name: "Tile Gallery",
            type: "FRAME",
            layoutMode: "GRID",
            itemSpacing: 16,
            children: [
              { id: "1:2", name: "Card A", type: "FRAME" },
              { id: "1:3", name: "Card B", type: "FRAME" }
            ]
          }
        ]
      },
      { entries: [] }
    );

    expect(ast.roots[0]).toMatchObject({
      kind: "layout",
      layout: {
        direction: "grid",
        gap: 16
      }
    });
    expect(ast.warnings).not.toContainEqual(
      expect.objectContaining({ kind: "ambiguous-layout", nodeId: "1:1" })
    );
  });

  it("normalizes constraints and resizing metadata into every AST node", () => {
    const ast = buildDesignAst(
      {
        selectedNodeIds: ["1:1"],
        nodes: [
          {
            id: "1:1",
            name: "Responsive Panel",
            type: "FRAME",
            layoutMode: "VERTICAL",
            constraints: { horizontal: "SCALE", vertical: "TOP_BOTTOM" },
            layoutSizingHorizontal: "FILL",
            layoutSizingVertical: "HUG",
            layoutGrow: 1,
            layoutAlign: "STRETCH",
            layoutPositioning: "AUTO"
          }
        ]
      },
      { entries: [] }
    );

    expect(ast.roots[0]).toMatchObject({
      constraints: { horizontal: "scale", vertical: "top-bottom" },
      resizing: {
        horizontal: "fill",
        vertical: "hug",
        grow: 1,
        align: "stretch",
        positioning: "auto"
      }
    });
  });
});
