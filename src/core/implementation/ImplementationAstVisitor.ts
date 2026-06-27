import type {
  ImplementedComponent,
  ImplementedLayout,
  ImplementedState,
  ImplementedToken,
  ImplementationAst
} from "./ImplementationAst";

export interface ImplementationAstVisitContext<TState> {
  readonly state: TState;
  readonly depth: number;
  readonly path: readonly string[];
}

export interface ImplementationComponentDetailVisitContext<TState>
  extends ImplementationAstVisitContext<TState> {
  readonly component: ImplementedComponent;
}

export interface ImplementationAstVisitor<TState> {
  readonly visitComponent?: (
    component: ImplementedComponent,
    context: ImplementationAstVisitContext<TState>
  ) => void;
  readonly visitToken?: (
    token: ImplementedToken,
    context: ImplementationComponentDetailVisitContext<TState>
  ) => void;
  readonly visitLayout?: (
    layout: ImplementedLayout,
    context: ImplementationComponentDetailVisitContext<TState>
  ) => void;
  readonly visitState?: (
    state: ImplementedState,
    context: ImplementationComponentDetailVisitContext<TState>
  ) => void;
}

export const visitImplementationAst = <TState>(
  ast: ImplementationAst,
  visitor: ImplementationAstVisitor<TState>,
  state: TState
): TState => {
  ast.components.forEach((component) =>
    visitImplementedComponent(component, visitor, state, 0, [])
  );
  return state;
};

const visitImplementedComponent = <TState>(
  component: ImplementedComponent,
  visitor: ImplementationAstVisitor<TState>,
  state: TState,
  depth: number,
  parentPath: readonly string[]
): void => {
  const path = [...parentPath, component.id];
  const context: ImplementationAstVisitContext<TState> = { state, depth, path };
  const detailContext: ImplementationComponentDetailVisitContext<TState> = {
    ...context,
    component
  };

  visitor.visitComponent?.(component, context);

  component.tokens?.forEach((token) => {
    visitor.visitToken?.(token, detailContext);
  });

  if (component.layout) {
    visitor.visitLayout?.(component.layout, detailContext);
  }

  component.states?.forEach((implementedState) => {
    visitor.visitState?.(implementedState, detailContext);
  });

  component.children?.forEach((child) => {
    visitImplementedComponent(child, visitor, state, depth + 1, path);
  });
};
