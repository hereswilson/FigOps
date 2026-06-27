import { describe, expect, it } from "vitest";
import type { ComponentMap } from "@core/codegen/ComponentMap";
import type { DesignAst } from "@modules/code-generation";
import {
  buildHandoffBaseline,
  compareDesignToHandoffBaseline,
  createHandoffLifecycleEvent,
  summarizeHandoffLifecycle
} from "@modules/task-management";

const previousAst: DesignAst = {
  sourceNodeIds: ["checkout"],
  warnings: [],
  roots: [
    {
      id: "checkout",
      kind: "layout",
      name: "Checkout",
      sourceType: "FRAME",
      tokens: [{ property: "itemSpacing", name: "space.300", fallbackValue: "12" }],
      children: [
        {
          id: "button",
          kind: "component",
          name: "Primary Button",
          sourceType: "INSTANCE",
          tokens: [{ property: "fills", name: "color.action.primary", fallbackValue: "#0055ff" }],
          children: [],
          component: {
            figmaComponentName: "Primary Button",
            targetComponentName: "Button",
            variants: [{ name: "Variant", value: "Primary" }]
          }
        }
      ],
      layout: {
        direction: "row",
        gap: 12,
        padding: { top: 0, right: 0, bottom: 0, left: 0 }
      }
    }
  ]
};

const currentAst: DesignAst = {
  ...previousAst,
  roots: [
    {
      id: "checkout",
      kind: "layout",
      name: "Checkout",
      sourceType: "FRAME",
      tokens: [{ property: "itemSpacing", name: "space.400", fallbackValue: "16" }],
      layout: {
        direction: "column",
        gap: 16,
        padding: { top: 0, right: 0, bottom: 0, left: 0 }
      },
      children: [
        {
          id: "button",
          kind: "component",
          name: "Primary Button",
          sourceType: "INSTANCE",
          tokens: [{ property: "fills", name: "color.action.primary", fallbackValue: "#0055ff" }],
          children: [],
          component: {
            figmaComponentName: "Primary Button",
            targetComponentName: "ActionButton",
            variants: [{ name: "Variant", value: "Primary" }]
          }
        }
      ]
    }
  ]
};

const componentMap: ComponentMap = {
  entries: [
    {
      figmaComponentName: "Primary Button",
      targetComponentName: "Button",
      framework: "reactJsx"
    }
  ]
};

describe("HandoffLifecycle", () => {
  it("records explicit lifecycle states and summarizes the latest handoff status", () => {
    const events = [
      createHandoffLifecycleEvent({
        state: "draft",
        nodeId: "checkout",
        itemId: "123",
        occurredAt: "2026-06-04T12:00:00.000Z",
        summary: "Initial handoff draft"
      }),
      createHandoffLifecycleEvent({
        state: "ready",
        nodeId: "checkout",
        itemId: "123",
        occurredAt: "2026-06-04T12:30:00.000Z",
        summary: "Ready for implementation"
      })
    ];

    expect(summarizeHandoffLifecycle(events)).toEqual({
      state: "ready",
      nodeId: "checkout",
      itemId: "123",
      summary: "Ready for implementation",
      occurredAt: "2026-06-04T12:30:00.000Z",
      providerStatusLabel: "Ready for implementation",
      canvasStatus: {
        badge: "READY",
        relaunchAction: "Open FigOps to sync"
      }
    });
  });

  it("compares the current design against the last reviewed handoff baseline", () => {
    const baseline = buildHandoffBaseline({
      designAst: previousAst,
      componentMap,
      handoffId: "handoff-1",
      createdAt: "2026-06-04T12:00:00.000Z"
    });

    expect(compareDesignToHandoffBaseline(currentAst, baseline)).toEqual({
      handoffId: "handoff-1",
      changed: true,
      summary: "3 changes since the last reviewed handoff.",
      groups: [
        {
          kind: "token",
          changes: [
            {
              path: "Checkout.tokens.itemSpacing",
              before: "space.300",
              after: "space.400"
            }
          ]
        },
        {
          kind: "layout",
          changes: [
            {
              path: "Checkout.layout.direction",
              before: "row",
              after: "column"
            },
            {
              path: "Checkout.layout.gap",
              before: 12,
              after: 16
            }
          ]
        },
        {
          kind: "component-map",
          changes: [
            {
              path: "Primary Button.targetComponentName",
              before: "Button",
              after: "ActionButton"
            }
          ]
        }
      ]
    });
  });

  it("builds and compares handoff baseline signatures with one design-tree walk per operation", () => {
    const previous = observedDesignAst(40);
    const current = observedDesignAst(40);

    const baseline = buildHandoffBaseline({
      designAst: previous.ast,
      componentMap: observedComponentMap(40),
      handoffId: "handoff-linear",
      createdAt: "2026-06-04T12:00:00.000Z"
    });

    expect(previous.childAccessCount()).toBe(previous.nodeCount);

    const comparison = compareDesignToHandoffBaseline(current.ast, baseline);

    expect(comparison.changed).toBe(false);
    expect(current.childAccessCount()).toBe(current.nodeCount);
  });
});

const observedDesignAst = (
  componentCount: number
): {
  readonly ast: DesignAst;
  readonly childAccessCount: () => number;
  readonly nodeCount: number;
} => {
  let childAccesses = 0;
  const childNodes = Array.from({ length: componentCount }, (_, index) =>
    observedComponentNode(index, () => {
      childAccesses += 1;
    })
  );
  const root = observedLayoutNode(childNodes, () => {
    childAccesses += 1;
  });

  return {
    ast: {
      sourceNodeIds: ["observed-root", ...childNodes.map((node) => node.id)],
      warnings: [],
      roots: [root]
    },
    childAccessCount: () => childAccesses,
    nodeCount: componentCount + 1
  };
};

const observedLayoutNode = (
  children: readonly DesignAst["roots"][number][],
  recordChildAccess: () => void
): DesignAst["roots"][number] => ({
  id: "observed-root",
  kind: "layout",
  name: "Observed Checkout",
  sourceType: "FRAME",
  tokens: [{ property: "itemSpacing", name: "space.300", fallbackValue: "12" }],
  get children() {
    recordChildAccess();
    return children;
  },
  layout: {
    direction: "row",
    gap: 12,
    padding: { top: 0, right: 0, bottom: 0, left: 0 }
  }
});

const observedComponentNode = (
  index: number,
  recordChildAccess: () => void
): DesignAst["roots"][number] => ({
  id: `observed-component-${index}`,
  kind: "component",
  name: `Observed Component ${index}`,
  sourceType: "INSTANCE",
  tokens: [{ property: "fills", name: `color.observed.${index}`, fallbackValue: "#0055ff" }],
  get children() {
    recordChildAccess();
    return [];
  },
  component: {
    figmaComponentName: `Observed Component ${index}`,
    targetComponentName: `ObservedTarget${index}`
  }
});

const observedComponentMap = (count: number): ComponentMap => ({
  entries: Array.from({ length: count }, (_, index) => ({
    figmaComponentName: `Observed Component ${index}`,
    targetComponentName: `ObservedTarget${index}`,
    framework: "reactJsx" as const
  }))
});
