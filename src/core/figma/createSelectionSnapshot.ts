import type { SelectionNodeSnapshot, SelectionSnapshot } from "./SelectionSnapshot";

export interface CreateSelectionSnapshotOptions {
  readonly resolveVariableName?: (id: string) => string | undefined;
  readonly resolveComponentName?: (id: string) => string | undefined;
}

export const createSelectionSnapshotFromNodesAsync = async (
  nodes: readonly SceneNode[],
  options: CreateSelectionSnapshotOptions = {}
): Promise<SelectionSnapshot> => {
  const componentNames = new Map<string, string>();
  const visit = async (node: SceneNode): Promise<void> => {
    if (node.type === "INSTANCE") {
      const component = await node.getMainComponentAsync();
      if (component) componentNames.set(node.id, component.name);
    }
    if ("children" in node) {
      for (const child of node.children) await visit(child);
    }
  };
  for (const node of nodes) await visit(node);
  return createSelectionSnapshotFromNodes(nodes, {
    ...options,
    resolveComponentName: (id) => componentNames.get(id) ?? options.resolveComponentName?.(id)
  });
};

export const createSelectionSnapshotFromNodes = (
  nodes: readonly SceneNode[],
  options: CreateSelectionSnapshotOptions = {}
): SelectionSnapshot => ({
  selectedNodeIds: nodes.map((node) => node.id),
  nodes: nodes.map((node) => createNodeSnapshot(node, options))
});

export const createNodeSnapshot = (
  node: SceneNode,
  options: CreateSelectionSnapshotOptions = {}
): SelectionNodeSnapshot => {
  const maybeText = "characters" in node ? node.characters : undefined;
  const maybeChildren = "children" in node ? node.children.map((child) => createNodeSnapshot(child, options)) : undefined;
  const maybeComponent = node.type === "INSTANCE" ? options.resolveComponentName?.(node.id) : undefined;

  return {
    id: node.id,
    name: node.name,
    type: node.type,
    text: maybeText,
    componentName: maybeComponent,
    children: maybeChildren,
    fills: snapshotFills(node),
    boundVariables: snapshotBoundVariables(node, options),
    componentProperties: snapshotComponentProperties(node),
    constraints: snapshotConstraints(node),
    ...snapshotResizing(node),
    ...snapshotAutoLayout(node)
  };
};

const snapshotFills = (node: SceneNode): SelectionNodeSnapshot["fills"] => {
  if (!("fills" in node) || !Array.isArray(node.fills)) {
    return undefined;
  }

  return node.fills.map((paint) => {
    if (paint.type !== "SOLID") {
      return { type: paint.type };
    }

    return {
      type: paint.type,
      color: {
        r: paint.color.r,
        g: paint.color.g,
        b: paint.color.b,
        a: paint.opacity
      }
    };
  });
};

const snapshotBoundVariables = (
  node: SceneNode,
  options: CreateSelectionSnapshotOptions
): SelectionNodeSnapshot["boundVariables"] => {
  if (!("boundVariables" in node) || !node.boundVariables) {
    return undefined;
  }

  return Object.fromEntries(
    Object.entries(node.boundVariables).map(([property, value]) => [
      property,
      normalizeVariableAlias(value, options)
    ])
  );
};

const normalizeVariableAlias = (
  value: unknown,
  options: CreateSelectionSnapshotOptions
): string | readonly string[] => {
  if (Array.isArray(value)) {
    return value.map((entry) => normalizeVariableAlias(entry, options)).flat();
  }

  if (typeof value === "object" && value !== null && "id" in value) {
    const id = String((value as { id: unknown }).id);
    return options.resolveVariableName?.(id) ?? id;
  }

  return String(value);
};

const snapshotComponentProperties = (
  node: SceneNode
): SelectionNodeSnapshot["componentProperties"] => {
  if (!("componentProperties" in node) || !node.componentProperties) {
    return undefined;
  }

  return Object.fromEntries(
    Object.entries(node.componentProperties).flatMap(([name, property]) => {
      if (!isComponentPropertyLike(property)) {
        return [];
      }

      return [
        [
          name,
          {
            type: property.type,
            value: property.value
          }
        ]
      ];
    })
  );
};

const isComponentPropertyLike = (
  property: unknown
): property is { readonly type: string; readonly value: string | number | boolean } => {
  if (typeof property !== "object" || property === null) {
    return false;
  }

  const value = (property as { readonly value?: unknown }).value;
  return (
    "type" in property &&
    (typeof value === "string" || typeof value === "number" || typeof value === "boolean")
  );
};

const snapshotConstraints = (node: SceneNode): SelectionNodeSnapshot["constraints"] => {
  if (!("constraints" in node) || !node.constraints) {
    return undefined;
  }

  return {
    horizontal: String(node.constraints.horizontal),
    vertical: String(node.constraints.vertical)
  };
};

const snapshotResizing = (
  node: SceneNode
): Pick<
  SelectionNodeSnapshot,
  "layoutAlign" | "layoutGrow" | "layoutPositioning" | "layoutSizingHorizontal" | "layoutSizingVertical"
> => ({
  layoutSizingHorizontal:
    "layoutSizingHorizontal" in node ? String(node.layoutSizingHorizontal) : undefined,
  layoutSizingVertical:
    "layoutSizingVertical" in node ? String(node.layoutSizingVertical) : undefined,
  layoutGrow: "layoutGrow" in node && typeof node.layoutGrow === "number" ? node.layoutGrow : undefined,
  layoutAlign: "layoutAlign" in node ? String(node.layoutAlign) : undefined,
  layoutPositioning: "layoutPositioning" in node ? String(node.layoutPositioning) : undefined
});

const snapshotAutoLayout = (
  node: SceneNode
): Pick<
  SelectionNodeSnapshot,
  | "counterAxisAlignItems"
  | "itemSpacing"
  | "layoutMode"
  | "paddingBottom"
  | "paddingLeft"
  | "paddingRight"
  | "paddingTop"
  | "primaryAxisAlignItems"
> => {
  if (!("layoutMode" in node)) {
    return {};
  }

  return {
    layoutMode: node.layoutMode,
    itemSpacing: "itemSpacing" in node ? node.itemSpacing : undefined,
    paddingTop: "paddingTop" in node ? node.paddingTop : undefined,
    paddingRight: "paddingRight" in node ? node.paddingRight : undefined,
    paddingBottom: "paddingBottom" in node ? node.paddingBottom : undefined,
    paddingLeft: "paddingLeft" in node ? node.paddingLeft : undefined,
    primaryAxisAlignItems:
      "primaryAxisAlignItems" in node ? node.primaryAxisAlignItems : undefined,
    counterAxisAlignItems:
      "counterAxisAlignItems" in node ? node.counterAxisAlignItems : undefined
  };
};
