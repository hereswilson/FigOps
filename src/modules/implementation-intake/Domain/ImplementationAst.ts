import type { DesignAst, DesignAstNode } from "@core/design/DesignAst";
import {
  flattenDesignAstNodes,
  flattenImplementationComponents
} from "@core/design/DesignAstTraversal";
import type { ImplementedComponent, ImplementationAst } from "@core/implementation/ImplementationAst";
import { toCamelCase } from "@core/text/Naming";

export type {
  ImplementedComponent,
  ImplementedLayout,
  ImplementedResizing,
  ImplementedState,
  ImplementedToken,
  ImplementationAst
} from "@core/implementation/ImplementationAst";

export interface ImplementationComparisonResult {
  readonly sourceId: string;
  readonly differences: readonly ImplementationDifference[];
}

export interface ImplementationDifference {
  readonly id: string;
  readonly kind:
    | "extra-component"
    | "layout-direction-mismatch"
    | "missing-component"
    | "prop-mismatch"
    | "resizing-mismatch"
    | "spacing-mismatch"
    | "state-mismatch"
    | "token-mismatch"
    | "variant-mismatch";
  readonly severity: "info" | "review";
  readonly designNodeId?: string;
  readonly implementationNodeId?: string;
  readonly path: string;
  readonly designValue?: string | number | boolean;
  readonly implementationValue?: string | number | boolean;
  readonly message: string;
}

export type DesignerApprovalAction = "accept-implementation" | "keep-design";

export interface ImplementationApprovalIntent {
  readonly differenceId: string;
  readonly action: DesignerApprovalAction;
  readonly note?: string;
}

export interface ImplementationParserRequest {
  readonly sourceId: string;
  readonly sourceKind:
    | "angular"
    | "dom"
    | "jsx"
    | "razor"
    | "react"
    | "storybook"
    | "svelte"
    | "vue";
  readonly source: string;
}

export interface ImplementationParser {
  parse(request: ImplementationParserRequest): ImplementationAst;
}

export interface ImplementationApprovalIntentRepository {
  save(intent: ImplementationApprovalIntent): Promise<ImplementationApprovalIntent>;
  list(): Promise<readonly ImplementationApprovalIntent[]>;
}

export const compareImplementationToDesign = (
  designAst: DesignAst,
  implementationAst: ImplementationAst
): ImplementationComparisonResult => {
  const implementationComponents = flattenImplementationComponents(implementationAst.components);
  const implementationComponentsByName = implementationComponentIndex(implementationComponents);
  const nextImplementationIndexesByName = new Map<string, number>();
  const usedImplementationIds = new Set<string>();
  const differences = comparableDesignNodes(designAst.roots).flatMap((designNode) => {
    const expectedName = implementationNameForDesignNode(designNode);
    const implementationComponent = takeNextImplementationComponent(
      expectedName,
      implementationComponentsByName,
      nextImplementationIndexesByName,
      usedImplementationIds
    );

    if (!implementationComponent) {
      return [
        {
          id: `missing-component:${designNode.id}:${expectedName}`,
          kind: "missing-component" as const,
          severity: "review" as const,
          designNodeId: designNode.id,
          path: expectedName,
          message: `${expectedName} is present in design but missing from the implementation.`
        }
      ];
    }

    usedImplementationIds.add(implementationComponent.id);
    return compareDesignNodeToImplementation(designNode, implementationComponent, expectedName);
  });

  implementationComponents.forEach((component) => {
    if (!usedImplementationIds.has(component.id)) {
      differences.push({
        id: `extra-component:${component.id}:${component.name}`,
        kind: "extra-component",
        severity: "info",
        implementationNodeId: component.id,
        path: component.name,
        message: `${component.name} exists in implementation but was not matched to the design.`
      });
    }
  });

  return {
    sourceId: implementationAst.sourceId,
    differences
  };
};

type DesignComponentNode = Extract<DesignAstNode, { readonly kind: "component" }>;
type DesignLayoutNode = Extract<DesignAstNode, { readonly kind: "layout" }>;

const comparableDesignNodes = (nodes: readonly DesignAstNode[]): readonly DesignAstNode[] =>
  flattenDesignAstNodes(nodes).filter(
    (node) =>
      node.kind === "component" ||
      node.kind === "layout" ||
      node.tokens.length > 0 ||
      node.resizing !== undefined
  );

const implementationComponentIndex = (
  components: readonly ImplementedComponent[]
): ReadonlyMap<string, readonly ImplementedComponent[]> => {
  const index = new Map<string, ImplementedComponent[]>();

  for (const component of components) {
    const componentsForName = index.get(component.name);
    if (componentsForName) {
      componentsForName.push(component);
    } else {
      index.set(component.name, [component]);
    }
  }

  return index;
};

const takeNextImplementationComponent = (
  name: string,
  index: ReadonlyMap<string, readonly ImplementedComponent[]>,
  nextIndexesByName: Map<string, number>,
  usedImplementationIds: ReadonlySet<string>
): ImplementedComponent | undefined => {
  const candidates = index.get(name);
  if (!candidates) {
    return undefined;
  }

  let nextIndex = nextIndexesByName.get(name) ?? 0;

  while (nextIndex < candidates.length) {
    const candidate = candidates[nextIndex];
    nextIndex += 1;
    nextIndexesByName.set(name, nextIndex);

    if (!usedImplementationIds.has(candidate.id)) {
      return candidate;
    }
  }

  return undefined;
};

const implementationNameForDesignNode = (node: DesignAstNode): string =>
  node.kind === "component"
    ? node.component.targetComponentName ?? node.component.figmaComponentName
    : node.name;

const compareDesignNodeToImplementation = (
  designNode: DesignAstNode,
  implementationComponent: ImplementedComponent,
  componentName: string
): ImplementationDifference[] => [
  ...compareTokens(designNode, implementationComponent, componentName),
  ...(designNode.kind === "layout"
    ? compareLayout(designNode, implementationComponent, componentName)
    : []),
  ...compareResizing(designNode, implementationComponent, componentName),
  ...(designNode.kind === "component"
    ? [
        ...compareComponentProps(designNode, implementationComponent, componentName),
        ...compareStates(designNode, implementationComponent, componentName)
      ]
    : [])
];

const compareComponentProps = (
  designComponent: DesignComponentNode,
  implementationComponent: ImplementedComponent,
  componentName: string
): ImplementationDifference[] => {
  const designProps = designPropsForComponent(designComponent);
  const implementationProps = implementationComponent.props ?? {};
  const variantPropNames = new Set(
    (designComponent.component.variants ?? []).map((variant) => toCamelCase(variant.name))
  );

  return Object.entries(designProps).flatMap(([propName, designValue]) => {
    const implementationValue = implementationProps[propName];
    if (implementationValue === designValue) {
      return [];
    }

    const isVariant = variantPropNames.has(propName);

    return [
      {
        id: `${isVariant ? "variant-mismatch" : "prop-mismatch"}:${designComponent.id}:${propName}`,
        kind: isVariant ? "variant-mismatch" : "prop-mismatch",
        severity: "review",
        designNodeId: designComponent.id,
        implementationNodeId: implementationComponent.id,
        path: `${componentName}.${propName}`,
        designValue,
        implementationValue,
        message: `${componentName} ${isVariant ? "variant" : "prop"} differs: design is ${String(
          designValue
        )}, implementation is ${String(implementationValue)}.`
      }
    ];
  });
};

const compareTokens = (
  designNode: DesignAstNode,
  implementationComponent: ImplementedComponent,
  componentName: string
): ImplementationDifference[] => {
  const implementationTokensByProperty = new Map(
    (implementationComponent.tokens ?? []).map((token) => [token.property, token])
  );

  return designNode.tokens.flatMap((designToken) => {
    const implementationToken = implementationTokensByProperty.get(designToken.property);
    const designValue = designToken.fallbackValue ?? designToken.name;
    const implementationValue = implementationToken?.value ?? implementationToken?.name;

    if (implementationValue === designValue) {
      return [];
    }

    return [
      {
        id: `token-mismatch:${designNode.id}:${designToken.property}`,
        kind: "token-mismatch" as const,
        severity: "review" as const,
        designNodeId: designNode.id,
        implementationNodeId: implementationComponent.id,
        path: `${componentName}.tokens.${designToken.property}`,
        designValue,
        implementationValue,
        message: `${componentName} token ${designToken.property} differs: design is ${String(
          designValue
        )}, implementation is ${String(implementationValue)}.`
      }
    ];
  });
};

const compareLayout = (
  designNode: DesignLayoutNode,
  implementationComponent: ImplementedComponent,
  componentName: string
): ImplementationDifference[] => [
  ...compareScalar({
    designNodeId: designNode.id,
    implementationNodeId: implementationComponent.id,
    kind: "layout-direction-mismatch",
    id: `layout-direction-mismatch:${designNode.id}`,
    path: `${componentName}.layout.direction`,
    label: `${componentName} layout direction`,
    designValue: designNode.layout.direction,
    implementationValue: implementationComponent.layout?.direction
  }),
  ...(designNode.layout.gap === undefined
    ? []
    : compareScalar({
        designNodeId: designNode.id,
        implementationNodeId: implementationComponent.id,
        kind: "spacing-mismatch",
        id: `spacing-mismatch:${designNode.id}:gap`,
        path: `${componentName}.layout.gap`,
        label: `${componentName} layout gap`,
        designValue: designNode.layout.gap,
        implementationValue: implementationComponent.layout?.gap
      }))
];

const compareResizing = (
  designNode: DesignAstNode,
  implementationComponent: ImplementedComponent,
  componentName: string
): ImplementationDifference[] => {
  const designResizing = designNode.resizing;
  if (!designResizing) {
    return [];
  }

  return (["horizontal", "vertical", "grow", "align", "positioning"] as const).flatMap((property) => {
    const designValue = designResizing[property];
    if (designValue === undefined) {
      return [];
    }

    return compareScalar({
      designNodeId: designNode.id,
      implementationNodeId: implementationComponent.id,
      kind: "resizing-mismatch",
      id: `resizing-mismatch:${designNode.id}:${property}`,
      path: `${componentName}.resizing.${property}`,
      label: `${componentName} resizing ${property}`,
      designValue,
      implementationValue: implementationComponent.layout?.resizing?.[property]
    });
  });
};

const compareStates = (
  designComponent: DesignComponentNode,
  implementationComponent: ImplementedComponent,
  componentName: string
): ImplementationDifference[] => {
  const implementationStates = Object.fromEntries(
    (implementationComponent.states ?? []).map((state) => [toCamelCase(state.name), state.value])
  );

  return (designComponent.component.states ?? []).flatMap((state) => {
    const stateName = toCamelCase(state.name);
    const implementationValue = implementationStates[stateName];
    if (implementationValue === state.value) {
      return [];
    }

    return [
      {
        id: `state-mismatch:${designComponent.id}:${stateName}`,
        kind: "state-mismatch" as const,
        severity: "review" as const,
        designNodeId: designComponent.id,
        implementationNodeId: implementationComponent.id,
        path: `${componentName}.state.${stateName}`,
        designValue: state.value,
        implementationValue,
        message: `${componentName} state ${stateName} differs: design is ${String(
          state.value
        )}, implementation is ${String(implementationValue)}.`
      }
    ];
  });
};

const compareScalar = (input: {
  readonly designNodeId: string;
  readonly implementationNodeId: string;
  readonly kind:
    | "layout-direction-mismatch"
    | "resizing-mismatch"
    | "spacing-mismatch";
  readonly id: string;
  readonly path: string;
  readonly label: string;
  readonly designValue: string | number | boolean;
  readonly implementationValue?: string | number | boolean;
}): ImplementationDifference[] => {
  if (input.designValue === input.implementationValue) {
    return [];
  }

  return [
    {
      id: input.id,
      kind: input.kind,
      severity: "review",
      designNodeId: input.designNodeId,
      implementationNodeId: input.implementationNodeId,
      path: input.path,
      designValue: input.designValue,
      implementationValue: input.implementationValue,
      message: `${input.label} differs: design is ${String(
        input.designValue
      )}, implementation is ${String(input.implementationValue)}.`
    }
  ];
};

const designPropsForComponent = (
  component: DesignComponentNode
): Record<string, string | number | boolean> => ({
  ...(component.component.defaultProps ?? {}),
  ...Object.fromEntries(
    (component.component.variants ?? []).map((variant) => [
      toCamelCase(variant.name),
      variant.value
    ])
  ),
  ...(component.component.props ?? {})
});
