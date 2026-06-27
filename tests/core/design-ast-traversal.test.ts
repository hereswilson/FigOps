import type { DesignAstNode } from "@core/design/DesignAst";
import {
  designComponentNodes,
  flattenDesignAstNodes,
  flattenDesignAstNodesWithDepth,
  flattenImplementationComponents
} from "@core/design/DesignAstTraversal";
import type { ImplementedComponent } from "@core/implementation/ImplementationAst";
import { describe, expect, it } from "vitest";

describe("DesignAstTraversal", () => {
  it("flattens design nodes in stable preorder", () => {
    const roots = [
      layout("root-a", [component("child-a1"), layout("child-a2", [component("grandchild-a2")])]),
      component("root-b")
    ];

    expect(flattenDesignAstNodes(roots).map((node) => node.id)).toEqual([
      "root-a",
      "child-a1",
      "child-a2",
      "grandchild-a2",
      "root-b"
    ]);
  });

  it("tracks design node depth during preorder traversal", () => {
    const roots = [layout("root", [layout("child", [component("grandchild")])])];

    expect(
      flattenDesignAstNodesWithDepth(roots).map(({ node, depth }) => [node.id, depth])
    ).toEqual([
      ["root", 0],
      ["child", 1],
      ["grandchild", 2]
    ]);
  });

  it("collects design component nodes and nested implementation components", () => {
    const designAst = {
      sourceNodeIds: ["root"],
      warnings: [],
      roots: [layout("root", [component("primary-button")])]
    };
    const implementation: readonly ImplementedComponent[] = [
      {
        id: "shell",
        name: "Shell",
        children: [
          {
            id: "button",
            name: "PrimaryButton"
          }
        ]
      }
    ];

    expect(designComponentNodes(designAst).map((node) => node.id)).toEqual(["primary-button"]);
    expect(flattenImplementationComponents(implementation).map((component) => component.id))
      .toEqual(["shell", "button"]);
  });
});

const layout = (
  id: string,
  children: readonly DesignAstNode[] = []
): DesignAstNode => ({
  id,
  kind: "layout",
  name: id,
  sourceType: "FRAME",
  tokens: [],
  children,
  layout: {
    direction: "column",
    padding: { top: 0, right: 0, bottom: 0, left: 0 }
  }
});

const component = (id: string): DesignAstNode => ({
  id,
  kind: "component",
  name: id,
  sourceType: "INSTANCE",
  tokens: [],
  children: [],
  component: {
    figmaComponentName: id,
    targetComponentName: id
  }
});
