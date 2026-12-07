import type { ComponentMap, ComponentMapEntry } from "@core/codegen/ComponentMap";
import type {
  DesignAst,
  DesignAstNode,
  DesignAstWarning,
  DesignComponentIdentity,
  DesignConstraints,
  DesignInteractionState,
  DesignLayout,
  DesignResizing,
  DesignTokenReference,
  DesignVariant
} from "@core/design/DesignAst";
import type {
  PaintSnapshot,
  SelectionNodeSnapshot,
  SelectionSnapshot
} from "@core/figma/SelectionSnapshot";
import { normalizeMetadataValue, toCamelCase } from "@core/text/Naming";

export type {
  DesignAst,
  DesignAstNode,
  DesignAstWarning,
  DesignComponentIdentity,
  DesignConstraints,
  DesignInteractionState,
  DesignLayout,
  DesignResizing,
  DesignTokenReference,
  DesignVariant
} from "@core/design/DesignAst";

export const buildDesignAst = (
  snapshot: SelectionSnapshot,
  componentMap: ComponentMap
): DesignAst => {
  const warnings: DesignAstWarning[] = [];
  const context: DesignAstBuildContext = {
    componentMapIndex: new Map(
      componentMap.entries.map((entry) => [entry.figmaComponentName, entry] as const)
    ),
    warnings
  };

  return {
    sourceNodeIds: snapshot.selectedNodeIds,
    roots: snapshot.nodes.map((node) => buildDesignAstNode(node, context)),
    warnings
  };
};

interface DesignAstBuildContext {
  readonly componentMapIndex: ReadonlyMap<string, ComponentMapEntry>;
  readonly warnings: DesignAstWarning[];
}

const buildDesignAstNode = (
  node: SelectionNodeSnapshot,
  context: DesignAstBuildContext
): DesignAstNode => {
  const children = node.children?.map((child) => buildDesignAstNode(child, context)) ?? [];
  const base = {
    id: node.id,
    name: node.name,
    sourceType: node.type,
    ...constraintsForNode(node),
    ...resizingForNode(node),
    tokens: tokenReferencesForNode(node),
    children
  };
  const layout = layoutForNode(node);
  addMissingTokenWarning(node, context.warnings);
  addAmbiguousLayoutWarning(node, layout, context.warnings);

  if (layout.direction !== "none" && node.type !== "INSTANCE" && !node.componentName) {
    return {
      ...base,
      kind: "layout",
      layout
    };
  }

  if (node.type === "TEXT") {
    return {
      ...base,
      kind: "text",
      text: {
        content: node.text ?? ""
      }
    };
  }

  if (node.type === "INSTANCE" || node.componentName) {
    const componentName = node.componentName ?? node.name;
    const mapping = context.componentMapIndex.get(componentName);
    if (!mapping) {
      context.warnings.push({
        nodeId: node.id,
        kind: "unmapped-component",
        message: `${componentName} is not mapped in the component dictionary.`
      });
    }
    addUnsupportedComponentPropertyWarnings(node, componentName, context.warnings);

    return {
      ...base,
      kind: "component",
      ...(layout.direction !== "none" ? { layout } : {}),
      component: componentIdentity(node, componentName, mapping)
    };
  }

  return {
    ...base,
    kind: "element"
  };
};

const componentIdentity = (
  node: SelectionNodeSnapshot,
  figmaComponentName: string,
  mapping: ComponentMapEntry | undefined
): DesignComponentIdentity => {
  const props = componentProps(node);
  const variants = componentVariants(node);
  const states = componentStates(node);

  return {
    figmaComponentName,
    ...(mapping?.targetComponentName ? { targetComponentName: mapping.targetComponentName } : {}),
    ...(mapping?.framework ? { framework: mapping.framework } : {}),
    ...(mapping?.defaultProps ? { defaultProps: mapping.defaultProps } : {}),
    ...(Object.keys(props).length > 0 ? { props } : {}),
    ...(variants.length > 0 ? { variants } : {}),
    ...(states.length > 0 ? { states } : {})
  };
};

const componentProps = (node: SelectionNodeSnapshot): Record<string, string | number | boolean> =>
  Object.fromEntries(componentPropertyEntries(node, ({ name, property }) =>
    property.type !== "VARIANT" ? [toCamelCase(name), property.value] : undefined
  ));

const componentVariants = (node: SelectionNodeSnapshot): readonly DesignVariant[] =>
  componentPropertyEntries(node, ({ name, property }) =>
    property.type === "VARIANT" && !isStateProperty(name)
      ? {
          name,
          value: property.value
        }
      : undefined
  );

const componentStates = (node: SelectionNodeSnapshot): readonly DesignInteractionState[] =>
  componentPropertyEntries(node, ({ name, property }) =>
    isStateProperty(name) || (property.type === "BOOLEAN" && /disabled/i.test(name))
      ? {
          name,
          value: property.value
        }
      : undefined
  );

const componentPropertyEntries = <TResult>(
  node: SelectionNodeSnapshot,
  mapper: (entry: {
    readonly name: string;
    readonly property: NonNullable<SelectionNodeSnapshot["componentProperties"]>[string];
  }) => TResult | undefined
): TResult[] => {
  const results: TResult[] = [];
  Object.entries(node.componentProperties ?? {}).forEach(([name, property]) => {
    const result = mapper({ name, property });
    if (result !== undefined) {
      results.push(result);
    }
  });

  return results;
};

const isStateProperty = (name: string): boolean =>
  /^(state|disabled|selected|hovered|focused|pressed)$/i.test(name);

const layoutForNode = (node: SelectionNodeSnapshot): DesignLayout => ({
  direction: directionForLayoutMode(node.layoutMode),
  ...(node.itemSpacing === undefined ? {} : { gap: node.itemSpacing }),
  padding: {
    top: node.paddingTop ?? 0,
    right: node.paddingRight ?? 0,
    bottom: node.paddingBottom ?? 0,
    left: node.paddingLeft ?? 0
  },
  ...(node.primaryAxisAlignItems
    ? { primaryAxisAlign: normalizeMetadataValue(node.primaryAxisAlignItems) }
    : {}),
  ...(node.counterAxisAlignItems
    ? { counterAxisAlign: normalizeMetadataValue(node.counterAxisAlignItems) }
    : {})
});

const constraintsForNode = (
  node: SelectionNodeSnapshot
): { readonly constraints?: DesignConstraints } =>
  node.constraints
    ? {
        constraints: {
          horizontal: normalizeMetadataValue(node.constraints.horizontal),
          vertical: normalizeMetadataValue(node.constraints.vertical)
        }
      }
    : {};

const resizingForNode = (node: SelectionNodeSnapshot): { readonly resizing?: DesignResizing } => {
  const resizing: DesignResizing = {
    ...(node.layoutSizingHorizontal
      ? { horizontal: normalizeMetadataValue(node.layoutSizingHorizontal) }
      : {}),
    ...(node.layoutSizingVertical ? { vertical: normalizeMetadataValue(node.layoutSizingVertical) } : {}),
    ...(node.layoutGrow === undefined ? {} : { grow: node.layoutGrow }),
    ...(node.layoutAlign ? { align: normalizeMetadataValue(node.layoutAlign) } : {}),
    ...(node.layoutPositioning
      ? { positioning: normalizeMetadataValue(node.layoutPositioning) }
      : {})
  };

  return Object.keys(resizing).length > 0 ? { resizing } : {};
};

const directionForLayoutMode = (
  layoutMode: SelectionNodeSnapshot["layoutMode"]
): DesignLayout["direction"] => {
  if (layoutMode === "HORIZONTAL") return "row";
  if (layoutMode === "VERTICAL") return "column";
  if (layoutMode === "GRID") return "grid";
  return "none";
};

const addMissingTokenWarning = (
  node: SelectionNodeSnapshot,
  warnings: DesignAstWarning[]
): void => {
  if (!hasVisibleFill(node) || hasBoundVariable(node, "fills")) {
    return;
  }

  warnings.push({
    nodeId: node.id,
    kind: "missing-token",
    message: `${node.name} has visible styling without a bound design token.`
  });
};

const addAmbiguousLayoutWarning = (
  node: SelectionNodeSnapshot,
  layout: DesignLayout,
  warnings: DesignAstWarning[]
): void => {
  if (layout.direction !== "none" || (node.children?.length ?? 0) < 2) {
    return;
  }

  warnings.push({
    nodeId: node.id,
    kind: "ambiguous-layout",
    message: `${node.name} has multiple children but no Figma auto-layout direction.`
  });
};

const addUnsupportedComponentPropertyWarnings = (
  node: SelectionNodeSnapshot,
  componentName: string,
  warnings: DesignAstWarning[]
): void => {
  Object.entries(node.componentProperties ?? {}).forEach(([propertyName, property]) => {
    if (supportedComponentPropertyTypes.has(property.type)) {
      return;
    }

    warnings.push({
      nodeId: node.id,
      kind: "unsupported-variant",
      message: `${componentName} uses unsupported component property type ${property.type} for ${propertyName}.`
    });
  });
};

const supportedComponentPropertyTypes = new Set(["BOOLEAN", "INSTANCE_SWAP", "TEXT", "VARIANT"]);

const hasVisibleFill = (node: SelectionNodeSnapshot): boolean =>
  Boolean(node.fills?.some((paint) => paint.type === "SOLID" && paint.color));

const hasBoundVariable = (node: SelectionNodeSnapshot, property: string): boolean =>
  Object.prototype.hasOwnProperty.call(node.boundVariables ?? {}, property);

const tokenReferencesForNode = (node: SelectionNodeSnapshot): readonly DesignTokenReference[] =>
  Object.entries(node.boundVariables ?? {}).flatMap(([property, value]) => {
    const names = Array.isArray(value) ? value : [value];
    const fallbackValue = fallbackValueForProperty(node, property);
    return names.map((name) => ({
      property,
      name: String(name),
      ...(fallbackValue === undefined ? {} : { fallbackValue })
    }));
  });

const fallbackValueForProperty = (
  node: SelectionNodeSnapshot,
  property: string
): string | undefined => {
  if (property === "itemSpacing" && node.itemSpacing !== undefined) {
    return String(node.itemSpacing);
  }

  if (property === "fills") {
    return node.fills?.map(colorToCss).find((value) => value.length > 0);
  }

  return undefined;
};

const colorToCss = (paint: PaintSnapshot): string => {
  if (!paint.color) return "";

  const red = channelToByte(paint.color.r);
  const green = channelToByte(paint.color.g);
  const blue = channelToByte(paint.color.b);
  const alpha = paint.color.a ?? 1;
  return alpha === 1
    ? `#${hex(red)}${hex(green)}${hex(blue)}`
    : `rgba(${red}, ${green}, ${blue}, ${trimAlpha(alpha)})`;
};

const channelToByte = (channel: number): number => Math.round(channel * 255);

const hex = (value: number): string => value.toString(16).padStart(2, "0");

const trimAlpha = (alpha: number): string => Number(alpha.toFixed(3)).toString();
