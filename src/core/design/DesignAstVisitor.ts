import type {
  DesignAst,
  DesignAstNode,
  DesignComponentNode,
  DesignElementNode,
  DesignLayoutNode,
  DesignTextNode,
  DesignTokenReference
} from "./DesignAst";

export interface DesignAstVisitContext<TState> {
  readonly state: TState;
  readonly depth: number;
  readonly path: readonly string[];
}

export interface DesignTokenVisitContext<TState> extends DesignAstVisitContext<TState> {
  readonly owner: DesignAstNode;
}

export interface DesignAstVisitor<TState> {
  readonly visitNode?: (
    node: DesignAstNode,
    context: DesignAstVisitContext<TState>
  ) => void;
  readonly visitComponent?: (
    node: DesignComponentNode,
    context: DesignAstVisitContext<TState>
  ) => void;
  readonly visitElement?: (
    node: DesignElementNode,
    context: DesignAstVisitContext<TState>
  ) => void;
  readonly visitLayout?: (
    node: DesignLayoutNode,
    context: DesignAstVisitContext<TState>
  ) => void;
  readonly visitText?: (
    node: DesignTextNode,
    context: DesignAstVisitContext<TState>
  ) => void;
  readonly visitToken?: (
    token: DesignTokenReference,
    context: DesignTokenVisitContext<TState>
  ) => void;
}

export const visitDesignAst = <TState>(
  ast: DesignAst,
  visitor: DesignAstVisitor<TState>,
  state: TState
): TState => {
  ast.roots.forEach((node) => visitDesignAstNode(node, visitor, state, 0, []));
  return state;
};

const visitDesignAstNode = <TState>(
  node: DesignAstNode,
  visitor: DesignAstVisitor<TState>,
  state: TState,
  depth: number,
  parentPath: readonly string[]
): void => {
  const path = [...parentPath, node.id];
  const context: DesignAstVisitContext<TState> = { state, depth, path };

  visitor.visitNode?.(node, context);
  visitSpecificDesignNode(node, visitor, context);

  node.tokens.forEach((token) => {
    visitor.visitToken?.(token, { ...context, owner: node });
  });

  node.children.forEach((child) => {
    visitDesignAstNode(child, visitor, state, depth + 1, path);
  });
};

const visitSpecificDesignNode = <TState>(
  node: DesignAstNode,
  visitor: DesignAstVisitor<TState>,
  context: DesignAstVisitContext<TState>
): void => {
  switch (node.kind) {
    case "component":
      visitor.visitComponent?.(node, context);
      return;
    case "element":
      visitor.visitElement?.(node, context);
      return;
    case "layout":
      visitor.visitLayout?.(node, context);
      return;
    case "text":
      visitor.visitText?.(node, context);
      return;
    default:
      assertNever(node);
  }
};

const assertNever = (_value: never): never => {
  throw new Error("Unhandled design AST node kind.");
};
