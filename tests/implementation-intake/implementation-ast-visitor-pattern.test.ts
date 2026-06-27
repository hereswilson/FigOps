import { describe, expect, it } from "vitest";
import type { DesignAst } from "@core/design/DesignAst";
import { visitDesignAst, type DesignAstVisitor } from "@core/design/DesignAstVisitor";
import type { ImplementationAst } from "@core/implementation/ImplementationAst";
import {
  visitImplementationAst,
  type ImplementationAstVisitor
} from "@core/implementation/ImplementationAstVisitor";

describe("implementation AST visitor pattern", () => {
  it("collects design and implementation traversal stats without duplicating recursion", () => {
    const stats = {
      designComponents: 0,
      designLayouts: 0,
      designTexts: 0,
      designElements: 0,
      designTokens: 0,
      implementationComponents: 0,
      implementationLayouts: 0,
      implementationStates: 0,
      implementationTokens: 0
    };

    const designStatsVisitor = {
      visitComponent: (_node, context) => {
        context.state.designComponents += 1;
      },
      visitElement: (_node, context) => {
        context.state.designElements += 1;
      },
      visitLayout: (_node, context) => {
        context.state.designLayouts += 1;
      },
      visitText: (_node, context) => {
        context.state.designTexts += 1;
      },
      visitToken: (_token, context) => {
        context.state.designTokens += 1;
      }
    } satisfies DesignAstVisitor<typeof stats>;

    const implementationStatsVisitor = {
      visitComponent: (_component, context) => {
        context.state.implementationComponents += 1;
      },
      visitLayout: (_layout, context) => {
        context.state.implementationLayouts += 1;
      },
      visitState: (_state, context) => {
        context.state.implementationStates += 1;
      },
      visitToken: (_token, context) => {
        context.state.implementationTokens += 1;
      }
    } satisfies ImplementationAstVisitor<typeof stats>;

    visitDesignAst(designAstFixture, designStatsVisitor, stats);
    visitImplementationAst(implementationAstFixture, implementationStatsVisitor, stats);

    expect(stats).toEqual({
      designComponents: 1,
      designLayouts: 1,
      designTexts: 1,
      designElements: 1,
      designTokens: 3,
      implementationComponents: 3,
      implementationLayouts: 1,
      implementationStates: 1,
      implementationTokens: 2
    });
  });

  it("visits nested design and implementation nodes in preorder with path metadata", () => {
    const visits: string[] = [];

    visitDesignAst(
      designAstFixture,
      {
        visitNode: (node, context) => {
          context.state.push(
            `design:${context.depth}:${context.path.join("/")}:${node.kind}:${node.name}`
          );
        }
      },
      visits
    );

    visitImplementationAst(
      implementationAstFixture,
      {
        visitComponent: (component, context) => {
          context.state.push(
            `implementation:${context.depth}:${context.path.join("/")}:${component.name}`
          );
        }
      },
      visits
    );

    expect(visits).toEqual([
      "design:0:design-shell:layout:Checkout Shell",
      "design:1:design-shell/design-card:component:Checkout Card",
      "design:2:design-shell/design-card/design-title:text:Title",
      "design:1:design-shell/design-divider:element:Divider",
      "implementation:0:impl-shell:CheckoutShell",
      "implementation:1:impl-shell/impl-card:CheckoutCard",
      "implementation:2:impl-shell/impl-card/impl-button:BaseButton"
    ]);
  });

  it("dispatches every design node kind to the matching visitor method", () => {
    const dispatchedKinds: string[] = [];

    visitDesignAst(
      designAstFixture,
      {
        visitComponent: (node, context) => context.state.push(`${node.kind}:${node.id}`),
        visitElement: (node, context) => context.state.push(`${node.kind}:${node.id}`),
        visitLayout: (node, context) => context.state.push(`${node.kind}:${node.id}`),
        visitText: (node, context) => context.state.push(`${node.kind}:${node.id}`)
      },
      dispatchedKinds
    );

    expect(dispatchedKinds).toEqual([
      "layout:design-shell",
      "component:design-card",
      "text:design-title",
      "element:design-divider"
    ]);
  });
});

const designAstFixture: DesignAst = {
  sourceNodeIds: ["design-shell"],
  warnings: [],
  roots: [
    {
      id: "design-shell",
      kind: "layout",
      name: "Checkout Shell",
      sourceType: "FRAME",
      tokens: [{ property: "fills", name: "Color/Surface", fallbackValue: "#fafafa" }],
      layout: {
        direction: "column",
        gap: 16,
        padding: { top: 24, right: 24, bottom: 24, left: 24 }
      },
      children: [
        {
          id: "design-card",
          kind: "component",
          name: "Checkout Card",
          sourceType: "INSTANCE",
          tokens: [{ property: "cornerRadius", name: "Radius/Card", fallbackValue: "8" }],
          component: {
            figmaComponentName: "Checkout Card",
            targetComponentName: "CheckoutCard"
          },
          children: [
            {
              id: "design-title",
              kind: "text",
              name: "Title",
              sourceType: "TEXT",
              tokens: [],
              text: { content: "Review order" },
              children: []
            }
          ]
        },
        {
          id: "design-divider",
          kind: "element",
          name: "Divider",
          sourceType: "RECTANGLE",
          tokens: [{ property: "stroke", name: "Color/Divider", fallbackValue: "#dddddd" }],
          children: []
        }
      ]
    }
  ]
};

const implementationAstFixture: ImplementationAst = {
  sourceId: "storybook:checkout",
  components: [
    {
      id: "impl-shell",
      name: "CheckoutShell",
      tokens: [{ property: "fills", name: "Color/Surface", value: "#fafafa" }],
      layout: { direction: "column", gap: 16 },
      children: [
        {
          id: "impl-card",
          name: "CheckoutCard",
          tokens: [{ property: "cornerRadius", name: "Radius/Card", value: "8" }],
          children: [
            {
              id: "impl-button",
              name: "BaseButton",
              states: [{ name: "disabled", value: false }]
            }
          ]
        }
      ]
    }
  ]
};
