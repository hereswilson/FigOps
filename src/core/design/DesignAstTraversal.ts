import type { DesignAst, DesignAstNode, DesignComponentNode } from "./DesignAst";
import type { ImplementedComponent } from "@core/implementation/ImplementationAst";

export interface DesignAstNodeWithDepth {
  readonly node: DesignAstNode;
  readonly depth: number;
}

export const flattenTree = <TItem>(
  roots: readonly TItem[],
  children: (item: TItem) => readonly TItem[]
): readonly TItem[] => {
  const flattened: TItem[] = [];
  const stack = [...roots].reverse();

  while (stack.length > 0) {
    const item = stack.pop();
    if (item === undefined) {
      continue;
    }

    flattened.push(item);

    const childItems = children(item);
    for (let index = childItems.length - 1; index >= 0; index -= 1) {
      stack.push(childItems[index]);
    }
  }

  return flattened;
};

export const flattenDesignAstNodes = (
  roots: readonly DesignAstNode[]
): readonly DesignAstNode[] => flattenTree(roots, (node) => node.children);

export const flattenDesignAstNodesWithDepth = (
  roots: readonly DesignAstNode[]
): readonly DesignAstNodeWithDepth[] => {
  const flattened: DesignAstNodeWithDepth[] = [];
  const stack = [...roots].reverse().map((node) => ({ node, depth: 0 }));

  while (stack.length > 0) {
    const item = stack.pop();
    if (item === undefined) {
      continue;
    }

    flattened.push(item);

    for (let index = item.node.children.length - 1; index >= 0; index -= 1) {
      stack.push({ node: item.node.children[index], depth: item.depth + 1 });
    }
  }

  return flattened;
};

export const designComponentNodes = (designAst: DesignAst): readonly DesignComponentNode[] =>
  flattenDesignAstNodes(designAst.roots).filter(
    (node): node is DesignComponentNode => node.kind === "component"
  );

export const flattenImplementationComponents = (
  components: readonly ImplementedComponent[]
): readonly ImplementedComponent[] =>
  flattenTree(components, (component) => component.children ?? []);
