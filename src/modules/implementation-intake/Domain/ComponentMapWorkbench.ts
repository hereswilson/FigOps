import type {
  ComponentMap,
  ComponentMapEntry,
  ComponentMapStorybookLink
} from "@core/codegen/ComponentMap";
import type { DesignAst, DesignAstNode } from "@core/design/DesignAst";
import {
  designComponentNodes,
  flattenDesignAstNodes,
  flattenImplementationComponents
} from "@core/design/DesignAstTraversal";
import type { ImplementationAst, ImplementedComponent } from "./ImplementationAst";

export interface ComponentMapSuggestion {
  readonly figmaComponentName: string;
  readonly suggestedTargetComponentName: string;
  readonly confidence: number;
  readonly reason: string;
  readonly manualOverride: boolean;
}

export interface ComponentMapDiagnostic {
  readonly kind: "mapped" | "missing-implementation" | "suggested";
  readonly figmaComponentName: string;
  readonly targetComponentName?: string;
}

export interface ComponentMapWorkbenchModel {
  readonly suggestions: readonly ComponentMapSuggestion[];
  readonly diagnostics: readonly ComponentMapDiagnostic[];
}

export interface StorybookVariantLink extends ComponentMapStorybookLink {
  readonly figmaComponentName: string;
}

export interface ComponentPlaygroundRequest {
  readonly designAst: DesignAst;
  readonly implementationAst: ImplementationAst;
  readonly componentMap: ComponentMap;
  readonly generatedExamples?: Readonly<Record<string, string>>;
}

export interface ComponentPlaygroundRow {
  readonly figmaComponentName: string;
  readonly targetComponentName: string;
  readonly variants: readonly { readonly name: string; readonly value: string | number | boolean }[];
  readonly states: readonly { readonly name: string; readonly value: string | number | boolean }[];
  readonly implementationProps: Record<string, string | number | boolean>;
  readonly generatedExample?: string;
  readonly storybookLinks: readonly ComponentMapStorybookLink[];
}

export type ResponsiveBreakpoint = "desktop" | "mobile" | "tablet" | "wide";

export interface ResponsiveBreakpointFrame {
  readonly breakpoint: ResponsiveBreakpoint;
  readonly nodeId: string;
  readonly frameName: string;
}

export interface ResponsiveHandoffPackage {
  readonly packageName: string;
  readonly frames: readonly ResponsiveBreakpointFrame[];
  readonly missingBreakpoints: readonly ResponsiveBreakpoint[];
}

export interface DesignChangeComparisonReadModel {
  readonly handoffId: string;
  readonly changed: boolean;
  readonly summary: string;
  readonly groups: readonly DesignChangeGroupReadModel[];
}

export interface DesignChangeGroupReadModel {
  readonly kind: "component-map" | "layout" | "token";
  readonly changes: readonly DesignChangeReadModel[];
}

export interface DesignChangeReadModel {
  readonly path: string;
  readonly before?: string | number | boolean;
  readonly after?: string | number | boolean;
}

export const buildComponentMapWorkbench = (
  designAst: DesignAst,
  implementationAst: ImplementationAst,
  componentMap: ComponentMap
): ComponentMapWorkbenchModel => {
  const indexes = componentWorkbenchIndexes(implementationAst, componentMap);
  const suggestions = componentNodes(designAst).map((node) =>
    suggestionForComponent(node.component.figmaComponentName, indexes)
  );

  return {
    suggestions,
    diagnostics: suggestions.map((suggestion) => ({
      kind: suggestion.manualOverride ? "suggested" : "mapped",
      figmaComponentName: suggestion.figmaComponentName,
      targetComponentName: suggestion.suggestedTargetComponentName
    }))
  };
};

export const attachStorybookVariantLinks = (
  componentMap: ComponentMap,
  links: readonly StorybookVariantLink[]
): ComponentMap => {
  const linksByFigmaComponentName = storybookLinksByFigmaComponentName(links);

  return {
    entries: componentMap.entries.map((entry) => ({
      ...entry,
      storybookLinks: [
        ...(entry.storybookLinks ?? []),
        ...(linksByFigmaComponentName.get(entry.figmaComponentName) ?? [])
      ]
    }))
  };
};

export const buildComponentPlayground = (
  request: ComponentPlaygroundRequest
): readonly ComponentPlaygroundRow[] => {
  const indexes = componentWorkbenchIndexes(request.implementationAst, request.componentMap);

  return componentNodes(request.designAst).map((node) => {
    const mapEntry = indexes.componentMapEntriesByFigmaName.get(node.component.figmaComponentName);
    const targetComponentName =
      mapEntry?.targetComponentName ??
      node.component.targetComponentName ??
      node.component.figmaComponentName;
    const implementation = indexes.implementationsByName.get(targetComponentName);

    return {
      figmaComponentName: node.component.figmaComponentName,
      targetComponentName,
      variants: node.component.variants ?? [],
      states: node.component.states ?? [],
      implementationProps: implementation?.props ?? {},
      ...(request.generatedExamples?.[targetComponentName]
        ? { generatedExample: request.generatedExamples[targetComponentName] }
        : {}),
      storybookLinks: mapEntry?.storybookLinks ?? []
    };
  });
};

export const groupBreakpointFrames = (designAst: DesignAst): ResponsiveHandoffPackage => {
  const frames = designAst.roots.flatMap((node) => {
    const breakpoint = breakpointForName(node.name);
    return breakpoint
      ? [
          {
            breakpoint,
            nodeId: node.id,
            frameName: node.name
          }
        ]
      : [];
  });
  const present = new Set(frames.map((frame) => frame.breakpoint));
  const missingBreakpoints = breakpointOrder.filter((breakpoint) => !present.has(breakpoint));

  return {
    packageName: packageNameForFrames(frames),
    frames: breakpointOrder.flatMap((breakpoint) =>
      frames.filter((frame) => frame.breakpoint === breakpoint)
    ),
    missingBreakpoints
  };
};

export const buildDesignChangeComparisonPreview = (
  designAst: DesignAst
): DesignChangeComparisonReadModel => {
  const nodes = flattenDesignNodes(designAst.roots);
  const tokenChanges = nodes.flatMap((node) =>
    node.tokens.slice(0, 3).map((token) => ({
      path: `${node.name}.tokens.${token.property}`,
      before: "last-reviewed",
      after: token.name
    }))
  );
  const layoutChanges = nodes.flatMap((node) =>
    node.kind === "layout" && node.layout.gap !== undefined
      ? [
          {
            path: `${node.name}.layout.gap`,
            before: "last-reviewed",
            after: node.layout.gap
          }
        ]
      : []
  );
  const groups = [
    { kind: "token" as const, changes: tokenChanges },
    { kind: "layout" as const, changes: layoutChanges }
  ].filter((group) => group.changes.length > 0);

  return {
    handoffId: "last-reviewed-handoff",
    changed: groups.length > 0,
    summary:
      groups.length === 0
        ? "No changes since the last reviewed handoff."
        : `${groups.reduce((total, group) => total + group.changes.length, 0)} changes since the last reviewed handoff.`,
    groups
  };
};

const suggestionForComponent = (
  figmaComponentName: string,
  indexes: ComponentWorkbenchIndexes
): ComponentMapSuggestion => {
  const existing = indexes.componentMapEntriesByFigmaName.get(figmaComponentName);
  const existingImplementation = existing
    ? indexes.implementationsByName.get(existing.targetComponentName)
    : undefined;
  if (existing && existingImplementation) {
    return {
      figmaComponentName,
      suggestedTargetComponentName: existing.targetComponentName,
      confidence: 0.92,
      reason: "Existing component-map entry matches an implemented component.",
      manualOverride: false
    };
  }

  const normalizedFigmaName = normalizeName(figmaComponentName);
  const guessed =
    indexes.normalizedImplementationsByName.get(normalizedFigmaName) ??
    indexes.fallbackImplementation;

  return {
    figmaComponentName,
    suggestedTargetComponentName: guessed?.name ?? figmaComponentName,
    confidence: guessed ? 0.74 : 0,
    reason: guessed
      ? "Implementation component name is the closest local match."
      : "No implementation component was available for matching.",
    manualOverride: true
  };
};

interface ComponentWorkbenchIndexes {
  readonly componentMapEntriesByFigmaName: ReadonlyMap<string, ComponentMapEntry>;
  readonly fallbackImplementation?: ImplementedComponent;
  readonly implementationsByName: ReadonlyMap<string, ImplementedComponent>;
  readonly normalizedImplementationsByName: ReadonlyMap<string, ImplementedComponent>;
}

const componentWorkbenchIndexes = (
  implementationAst: ImplementationAst,
  componentMap: ComponentMap
): ComponentWorkbenchIndexes => {
  const implementationsByName = new Map<string, ImplementedComponent>();
  const normalizedImplementationsByName = new Map<string, ImplementedComponent>();

  const implementations = flattenImplementationComponents(implementationAst.components);

  for (const implementation of implementations) {
    if (!implementationsByName.has(implementation.name)) {
      implementationsByName.set(implementation.name, implementation);
    }

    const normalizedName = normalizeName(implementation.name);
    if (!normalizedImplementationsByName.has(normalizedName)) {
      normalizedImplementationsByName.set(normalizedName, implementation);
    }
  }

  return {
    componentMapEntriesByFigmaName: new Map(
      componentMap.entries.map((entry) => [entry.figmaComponentName, entry])
    ),
    fallbackImplementation: implementations[0],
    implementationsByName,
    normalizedImplementationsByName
  };
};

const storybookLinksByFigmaComponentName = (
  links: readonly StorybookVariantLink[]
): ReadonlyMap<string, readonly ComponentMapStorybookLink[]> => {
  const grouped = new Map<string, ComponentMapStorybookLink[]>();

  for (const { figmaComponentName, ...link } of links) {
    const linksForComponent = grouped.get(figmaComponentName);
    if (linksForComponent) {
      linksForComponent.push(link);
    } else {
      grouped.set(figmaComponentName, [link]);
    }
  }

  return grouped;
};

const componentNodes = (designAst: DesignAst): Extract<DesignAstNode, { kind: "component" }>[] =>
  [...designComponentNodes(designAst)];

const flattenDesignNodes = (nodes: readonly DesignAstNode[]): readonly DesignAstNode[] =>
  flattenDesignAstNodes(nodes);

const breakpointOrder = ["mobile", "tablet", "desktop", "wide"] as const;

const breakpointForName = (name: string): ResponsiveBreakpoint | undefined => {
  const normalized = name.toLowerCase();
  return breakpointOrder.find((breakpoint) => normalized.includes(breakpoint));
};

const packageNameForFrames = (frames: readonly ResponsiveBreakpointFrame[]): string => {
  const first = frames[0]?.frameName ?? "Responsive Handoff";
  return first.replace(/\b(mobile|tablet|desktop|wide)\b/gi, "").replace(/\s+/g, " ").trim();
};

const normalizeName = (name: string): string =>
  name.toLowerCase().replace(/[^a-z0-9]/g, "");
