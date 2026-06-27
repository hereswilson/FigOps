import type { ComponentMap, CodegenFramework } from "@core/codegen/ComponentMap";
import type { ImplementationAst, ImplementedComponent } from "@core/implementation/ImplementationAst";
import {
  designComponentNodes,
  flattenDesignAstNodes,
  flattenDesignAstNodesWithDepth as flattenDesignAstNodesWithDepthCore,
  flattenImplementationComponents
} from "@core/design/DesignAstTraversal";
import type { DesignAst, DesignAstNode } from "./DesignAst";
import type { GeneratedSnippet } from "./CodegenTypes";

export interface TokenInspectionOptions {
  readonly implementationAst?: ImplementationAst;
}

export interface TokenInspectionReadModel {
  readonly selectedNodeIds: readonly string[];
  readonly references: readonly TokenInspectionReference[];
  readonly summary: {
    readonly totalReferences: number;
    readonly missingTokenWarnings: number;
    readonly implementationMismatches: number;
  };
}

export interface TokenInspectionReference {
  readonly nodeId: string;
  readonly nodeName: string;
  readonly property: string;
  readonly tokenName: string;
  readonly fallbackValue?: string;
  readonly depth: number;
  readonly implementationStatus: "match" | "mismatch" | "missing" | "not-compared";
  readonly implementationValue?: string;
}

export interface TokenSyncReviewRequest {
  readonly artifactName: string;
  readonly providerTarget: {
    readonly provider: string;
    readonly destination: string;
  };
  readonly before: Record<string, string>;
  readonly after: Record<string, string>;
  readonly note?: string;
}

export interface TokenSyncReview {
  readonly summary: string;
  readonly diff: readonly TokenSyncDiff[];
  readonly rawPayload: Record<string, string>;
  readonly providerTarget: TokenSyncReviewRequest["providerTarget"];
  readonly commitNote: string;
  readonly outboxDraft: {
    readonly operation: "publish-token-sync-review";
    readonly payload: {
      readonly artifactName: string;
      readonly provider: string;
      readonly destination: string;
      readonly rawPayload: Record<string, string>;
      readonly diff: readonly TokenSyncDiff[];
      readonly commitNote: string;
    };
  };
}

export interface TokenSyncDiff {
  readonly token: string;
  readonly kind: "added" | "changed" | "removed";
  readonly before?: string;
  readonly after?: string;
}

export interface PublishReviewRequest {
  readonly artifactName: string;
  readonly artifactKind: "comment" | "design-spec" | "documentation" | "snippet" | "status" | "token-artifact";
  readonly providerTarget: {
    readonly provider: string;
    readonly destination: string;
    readonly branch?: string;
    readonly pullRequestId?: string;
  };
  readonly before?: string;
  readonly after: string;
  readonly rawPayload: Record<string, unknown>;
  readonly note?: string;
}

export interface PublishReview {
  readonly summary: string;
  readonly diff: readonly PublishReviewDiff[];
  readonly rawPayload: Record<string, unknown>;
  readonly providerTarget: PublishReviewRequest["providerTarget"];
  readonly commitNote: string;
  readonly outboxDraft: {
    readonly operation: `publish-${PublishReviewRequest["artifactKind"]}-review`;
    readonly payload: Record<string, unknown>;
  };
}

export interface PublishReviewDiff {
  readonly kind: "added" | "changed" | "removed";
  readonly path: string;
  readonly before?: string;
  readonly after?: string;
}

export interface ComponentContractRequest {
  readonly designAst: DesignAst;
  readonly componentMap: ComponentMap;
  readonly figmaComponentName: string;
  readonly sourceEvidence?: readonly string[];
}

export interface ComponentContractsRequest {
  readonly designAst: DesignAst;
  readonly componentMap: ComponentMap;
  readonly sourceEvidence?: readonly string[];
}

export interface ComponentContract {
  readonly figmaComponentName: string;
  readonly targetComponentName: string;
  readonly framework?: CodegenFramework;
  readonly imports: readonly string[];
  readonly props: Record<string, string | number | boolean>;
  readonly variants: readonly { readonly name: string; readonly value: string | number | boolean }[];
  readonly snippets: readonly {
    readonly language: "tsx";
    readonly code: string;
  }[];
  readonly sourceEvidence: readonly string[];
}

export type BreakpointName = "desktop" | "mobile" | "tablet" | "wide";

export interface BreakpointFrame {
  readonly nodeId: string;
  readonly breakpoint: BreakpointName;
  readonly frameName: string;
}

export interface InteractionTag {
  readonly role?: string;
  readonly actions?: readonly string[];
  readonly states?: readonly string[];
  readonly navigationTarget?: string;
}

export interface DesignReadinessOptions {
  readonly breakpointFrames?: readonly BreakpointFrame[];
  readonly interactionTags?: Readonly<Record<string, InteractionTag>>;
}

export interface DesignReadinessScore {
  readonly score: number;
  readonly coverage: {
    readonly breakpoints: readonly BreakpointName[];
    readonly mappedComponents: number;
    readonly totalComponents: number;
    readonly taggedInteractiveNodes: number;
    readonly tokenizedNodes: number;
    readonly totalTokenWarnings: number;
  };
  readonly gaps: readonly {
    readonly kind: "breakpoint" | "component-map" | "interaction" | "token";
    readonly nodeId?: string;
    readonly message: string;
  }[];
}

export interface GenerationProfileRequest {
  readonly id: string;
  readonly framework: CodegenFramework;
  readonly library?: string;
  readonly importStyle?: "default" | "named" | "namespace";
  readonly accessibility?: readonly string[];
  readonly tokenNaming?: "camel" | "css-var" | "dot" | "kebab";
}

export interface GenerationProfile {
  readonly id: string;
  readonly framework: CodegenFramework;
  readonly library?: string;
  readonly importStyle: "default" | "named" | "namespace";
  readonly accessibility: readonly string[];
  readonly tokenNaming: "camel" | "css-var" | "dot" | "kebab";
}

export interface ArtifactBundle {
  readonly id: string;
  readonly files: readonly ArtifactBundleFile[];
  readonly sourceControlTarget?: {
    readonly provider: string;
    readonly repository: string;
    readonly branch: string;
  };
}

export interface ArtifactBundleFile {
  readonly kind: "component-map" | "handoff-metadata" | "snippet" | "tokens";
  readonly path: string;
  readonly content: string;
}

export interface ArtifactBundleRequest {
  readonly id: string;
  readonly snippets: readonly GeneratedSnippet[];
  readonly designAst: DesignAst;
  readonly componentMap: ComponentMap;
  readonly handoff: {
    readonly itemId: string;
    readonly status: string;
  };
  readonly sourceControlTarget?: ArtifactBundle["sourceControlTarget"];
}

export interface TokenDeliveryProfile {
  readonly id: string;
  readonly tokenFile: string;
  readonly styleDictionary: {
    readonly transforms: readonly string[];
    readonly platforms: readonly string[];
  };
  readonly docsTarget?: {
    readonly provider: string;
    readonly pageId: string;
  };
  readonly sourceControlTarget?: {
    readonly provider: string;
    readonly repository: string;
    readonly branch: string;
  };
  readonly reviewNote?: string;
}

export interface TokenSetSummaryOptions {
  readonly handoffScope: string;
}

export interface TokenSetSummary {
  readonly handoffScope: string;
  readonly sets: readonly {
    readonly name: string;
    readonly tokenCount: number;
    readonly nodeCount: number;
  }[];
}

export interface ThemeModeCoverageRequest {
  readonly requiredModes: readonly string[];
  readonly tokenModes: Readonly<Record<string, readonly string[]>>;
}

export interface ThemeModeCoverage {
  readonly requiredModes: readonly string[];
  readonly coveredModes: readonly string[];
  readonly missing: readonly {
    readonly tokenName: string;
    readonly modes: readonly string[];
  }[];
  readonly complete: boolean;
}

export interface TokenRemapIntentRequest {
  readonly id: string;
  readonly nodeId: string;
  readonly property: string;
  readonly fromToken: string;
  readonly toToken: string;
  readonly reason: string;
  readonly approved: boolean;
}

export interface TokenRemapIntent extends TokenRemapIntentRequest {
  readonly destructiveCanvasRewrite: false;
}

export interface HandoffDocumentationPreview {
  readonly title: string;
  readonly markdown: string;
}

export interface HandoffPreparationReadModel {
  readonly tokenInspection: TokenInspectionReadModel;
  readonly readiness: DesignReadinessScore;
  readonly componentContracts: readonly ComponentContract[];
  readonly generationProfile: GenerationProfile;
  readonly snippet: GeneratedSnippet;
  readonly publishReview: PublishReview;
  readonly artifactBundle: ArtifactBundle;
  readonly deliveryProfile: TokenDeliveryProfile;
  readonly tokenSetSummary: TokenSetSummary;
  readonly themeModeCoverage: ThemeModeCoverage;
  readonly tokenRemapIntents?: readonly TokenRemapIntent[];
  readonly livingTokenDocumentation?: HandoffDocumentationPreview;
  readonly designSystemReleaseDocumentation?: HandoffDocumentationPreview;
}

export const inspectDesignTokens = (
  designAst: DesignAst,
  options: TokenInspectionOptions = {}
): TokenInspectionReadModel => {
  const implementationComponentsByName = implementationComponentIndex(
    options.implementationAst?.components ?? []
  );
  const references = flattenDesignNodesWithDepth(designAst.roots).flatMap(({ node, depth }) =>
    node.tokens.map((token) => {
      const implementation = implementationForNode(node, implementationComponentsByName);
      const implementationToken = implementation?.tokensByProperty.get(token.property);
      const implementationValue = implementationToken?.value ?? implementationToken?.name;

      return {
        nodeId: node.id,
        nodeName: node.name,
        property: token.property,
        tokenName: token.name,
        ...(token.fallbackValue === undefined ? {} : { fallbackValue: token.fallbackValue }),
        depth,
        implementationStatus: implementationStatus(
          token.name,
          implementation?.component,
          implementationToken
        ),
        ...(implementationValue === undefined ? {} : { implementationValue })
      };
    })
  );

  return {
    selectedNodeIds: designAst.sourceNodeIds,
    references,
    summary: {
      totalReferences: references.length,
      missingTokenWarnings: designAst.warnings.filter((warning) => warning.kind === "missing-token")
        .length,
      implementationMismatches: references.filter(
        (reference) => reference.implementationStatus === "mismatch"
      ).length
    }
  };
};

export const buildTokenSyncReview = (request: TokenSyncReviewRequest): TokenSyncReview => {
  const diff = tokenDiff(request.before, request.after);
  const commitNote = request.note ?? `figops(tokens): review ${request.artifactName}`;

  return {
    summary: `${diff.length} token changes for ${request.artifactName} targeting ${request.providerTarget.provider}.`,
    diff,
    rawPayload: request.after,
    providerTarget: request.providerTarget,
    commitNote,
    outboxDraft: {
      operation: "publish-token-sync-review",
      payload: {
        artifactName: request.artifactName,
        provider: request.providerTarget.provider,
        destination: request.providerTarget.destination,
        rawPayload: request.after,
        diff,
        commitNote
      }
    }
  };
};

export const buildPublishReview = (request: PublishReviewRequest): PublishReview => {
  const diff = bodyDiff(request.before, request.after);
  const branchText = request.providerTarget.branch ? ` on ${request.providerTarget.branch}` : "";
  const prText = request.providerTarget.pullRequestId
    ? ` PR ${request.providerTarget.pullRequestId}`
    : "";
  const commitNote = request.note ?? `figops(${request.artifactKind}): review ${request.artifactName}`;

  return {
    summary: `${request.artifactKind} ${request.artifactName} targets ${request.providerTarget.provider} ${request.providerTarget.destination}${branchText}${prText}.`,
    diff,
    rawPayload: request.rawPayload,
    providerTarget: request.providerTarget,
    commitNote,
    outboxDraft: {
      operation: `publish-${request.artifactKind}-review`,
      payload: {
        artifactName: request.artifactName,
        artifactKind: request.artifactKind,
        provider: request.providerTarget.provider,
        destination: request.providerTarget.destination,
        ...(request.providerTarget.branch ? { branch: request.providerTarget.branch } : {}),
        ...(request.providerTarget.pullRequestId
          ? { pullRequestId: request.providerTarget.pullRequestId }
          : {}),
        rawPayload: request.rawPayload,
        diff,
        commitNote
      }
    }
  };
};

export const buildComponentContract = (request: ComponentContractRequest): ComponentContract => {
  const componentNode = componentNodes(request.designAst).find(
    (node) => node.component.figmaComponentName === request.figmaComponentName
  );
  const mapping = componentMapEntryIndex(request.componentMap).get(request.figmaComponentName);

  return componentContractFromNode({
    componentNode,
    figmaComponentName: request.figmaComponentName,
    mapping,
    sourceEvidence: request.sourceEvidence ?? []
  });
};

export const buildComponentContracts = (
  request: ComponentContractsRequest
): readonly ComponentContract[] => {
  const mappingsByFigmaName = componentMapEntryIndex(request.componentMap);

  return componentNodes(request.designAst).map((componentNode) =>
    componentContractFromNode({
      componentNode,
      figmaComponentName: componentNode.component.figmaComponentName,
      mapping: mappingsByFigmaName.get(componentNode.component.figmaComponentName),
      sourceEvidence: request.sourceEvidence ?? []
    })
  );
};

type ComponentNode = Extract<DesignAstNode, { kind: "component" }>;
type ComponentMapEntry = ComponentMap["entries"][number];

const componentContractFromNode = ({
  componentNode,
  figmaComponentName,
  mapping,
  sourceEvidence
}: {
  readonly componentNode?: ComponentNode;
  readonly figmaComponentName: string;
  readonly mapping?: ComponentMapEntry;
  readonly sourceEvidence: readonly string[];
}): ComponentContract => {
  const targetComponentName =
    mapping?.targetComponentName ??
    componentNode?.component.targetComponentName ??
    figmaComponentName;
  const props = {
    ...(mapping?.defaultProps ?? {}),
    ...(componentNode?.component.props ?? {})
  };

  return {
    figmaComponentName,
    targetComponentName,
    ...(mapping?.framework ? { framework: mapping.framework } : {}),
    imports: mapping?.imports ?? [],
    props,
    variants: componentNode?.component.variants ?? [],
    snippets: [
      {
        language: "tsx",
        code: `${tsxTag(targetComponentName, props)}`
      }
    ],
    sourceEvidence
  };
};

export const scoreDesignReadiness = (
  designAst: DesignAst,
  options: DesignReadinessOptions = {}
): DesignReadinessScore => {
  const nodes = flattenDesignNodes(designAst.roots);
  const breakpointFrames = options.breakpointFrames ?? [];
  const breakpoints = Array.from(new Set(breakpointFrames.map((frame) => frame.breakpoint))).sort();
  const missingRequiredBreakpoints = (["mobile", "tablet", "desktop"] as const).filter(
    (breakpoint) => !breakpoints.includes(breakpoint)
  );
  const interactionTags = options.interactionTags ?? {};
  const taggedInteractiveNodes = Object.values(interactionTags).filter(
    (tag) => tag.role || (tag.actions?.length ?? 0) > 0 || tag.navigationTarget
  ).length;
  const tokenGaps = designAst.warnings.flatMap((warning) =>
    warning.kind === "missing-token"
      ? [
          {
            kind: "token" as const,
            nodeId: warning.nodeId,
            message: warning.message
          }
        ]
      : []
  );
  const breakpointGaps = missingRequiredBreakpoints.map((breakpoint) => ({
    kind: "breakpoint" as const,
    message: `No ${breakpoint} breakpoint frame is linked.`
  }));
  const componentGaps: DesignReadinessScore["gaps"][number][] = [];
  const interactionGaps: DesignReadinessScore["gaps"][number][] = [];
  let mappedComponents = 0;
  let tokenizedNodes = 0;
  let totalComponents = 0;

  for (const node of nodes) {
    if (node.tokens.length > 0) {
      tokenizedNodes += 1;
    }

    if (node.kind !== "component") {
      continue;
    }

    totalComponents += 1;
    if (node.component.targetComponentName === undefined) {
      componentGaps.push({
        kind: "component-map",
        nodeId: node.id,
        message: `${node.component.figmaComponentName} is not mapped to an implementation component.`
      });
    } else {
      mappedComponents += 1;
    }

    if (node.name.match(/button|link|input|form|screen/i) && !interactionTags[node.id]) {
      interactionGaps.push({
        kind: "interaction",
        nodeId: node.id,
        message: `${node.name} needs role, action, state, or navigation tagging.`
      });
    }
  }
  const gaps = [...tokenGaps, ...breakpointGaps, ...componentGaps, ...interactionGaps];

  return {
    score: Math.max(0, 100 - tokenGaps.length * 8 - breakpointGaps.length * 10 - componentGaps.length * 12 - interactionGaps.length * 6),
    coverage: {
      breakpoints,
      mappedComponents,
      totalComponents,
      taggedInteractiveNodes,
      tokenizedNodes,
      totalTokenWarnings: tokenGaps.length
    },
    gaps
  };
};

export const buildGenerationProfile = (
  request: GenerationProfileRequest
): GenerationProfile => ({
  id: request.id,
  framework: request.framework,
  ...(request.library ? { library: request.library } : {}),
  importStyle: request.importStyle ?? "named",
  accessibility: request.accessibility ?? [],
  tokenNaming: request.tokenNaming ?? "css-var"
});

export const buildArtifactBundle = (request: ArtifactBundleRequest): ArtifactBundle => ({
  id: request.id,
  files: [
    ...request.snippets.map((snippet) => ({
      kind: "snippet" as const,
      path: `snippets/${snippet.framework}${snippet.fileExtension}`,
      content: snippet.code
    })),
    {
      kind: "tokens",
      path: "tokens/selection.tokens.json",
      content: JSON.stringify(tokensFromDesignAst(request.designAst), null, 2)
    },
    {
      kind: "component-map",
      path: "component-map.schema.json",
      content: JSON.stringify(request.componentMap, null, 2)
    },
    {
      kind: "handoff-metadata",
      path: "handoff.json",
      content: JSON.stringify(request.handoff, null, 2)
    }
  ],
  ...(request.sourceControlTarget ? { sourceControlTarget: request.sourceControlTarget } : {})
});

export const buildTokenDeliveryProfile = (
  profile: TokenDeliveryProfile
): TokenDeliveryProfile => profile;

export const buildTokenSetSummary = (
  designAst: DesignAst,
  options: TokenSetSummaryOptions
): TokenSetSummary => {
  const sets = new Map<string, { readonly tokens: Set<string>; readonly nodes: Set<string> }>();
  flattenDesignNodes(designAst.roots).forEach((node) => {
    node.tokens.forEach((token) => {
      const setName = token.name.split(/[./]/)[0] || "tokens";
      const current = sets.get(setName) ?? { tokens: new Set<string>(), nodes: new Set<string>() };
      current.tokens.add(token.name);
      current.nodes.add(node.id);
      sets.set(setName, current);
    });
  });

  return {
    handoffScope: options.handoffScope,
    sets: Array.from(sets.entries())
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([name, value]) => ({
        name,
        tokenCount: value.tokens.size,
        nodeCount: value.nodes.size
      }))
  };
};

export const buildThemeModeCoverage = (
  request: ThemeModeCoverageRequest
): ThemeModeCoverage => {
  const coveredModes = Array.from(new Set(Object.values(request.tokenModes).flat())).sort();
  const missing = Object.entries(request.tokenModes).flatMap(([tokenName, modes]) => {
    const modeSet = new Set(modes);
    const missingModes = request.requiredModes.filter((mode) => !modeSet.has(mode));
    return missingModes.length > 0 ? [{ tokenName, modes: missingModes }] : [];
  });

  return {
    requiredModes: request.requiredModes,
    coveredModes,
    missing,
    complete: missing.length === 0
  };
};

export const buildTokenRemapIntent = (
  request: TokenRemapIntentRequest
): TokenRemapIntent => ({
  ...request,
  destructiveCanvasRewrite: false
});

const tsxTag = (
  componentName: string,
  props: Record<string, string | number | boolean>,
  childText?: string
): string => {
  const attributes = Object.entries(props)
    .map(([name, value]) => `${name}=${attributeValue(value)}`)
    .join(" ");
  const open = attributes ? `<${componentName} ${attributes}` : `<${componentName}`;
  return childText ? `${open}>${escapeText(childText)}</${componentName}>` : `${open} />`;
};

export const componentNodes = (designAst: DesignAst): Extract<DesignAstNode, { kind: "component" }>[] =>
  [...designComponentNodes(designAst)];

const componentMapEntryIndex = (componentMap: ComponentMap): ReadonlyMap<string, ComponentMapEntry> => {
  const entriesByFigmaName = new Map<string, ComponentMapEntry>();

  for (const entry of componentMap.entries) {
    if (!entriesByFigmaName.has(entry.figmaComponentName)) {
      entriesByFigmaName.set(entry.figmaComponentName, entry);
    }
  }

  return entriesByFigmaName;
};

const flattenDesignNodes = (nodes: readonly DesignAstNode[]): readonly DesignAstNode[] =>
  flattenDesignAstNodes(nodes);

const flattenDesignNodesWithDepth = (
  nodes: readonly DesignAstNode[]
): readonly { readonly node: DesignAstNode; readonly depth: number }[] =>
  flattenDesignAstNodesWithDepthCore(nodes);

type ImplementationToken = NonNullable<ImplementedComponent["tokens"]>[number];

interface IndexedImplementationComponent {
  readonly component: ImplementedComponent;
  readonly order: number;
  readonly tokensByProperty: ReadonlyMap<string, ImplementationToken>;
}

const implementationComponentIndex = (
  components: readonly ImplementedComponent[]
): ReadonlyMap<string, IndexedImplementationComponent> => {
  const flattened = flattenImplementationComponents(components);
  const index = new Map<string, IndexedImplementationComponent>();

  flattened.forEach((component, order) => {
    if (index.has(component.name)) {
      return;
    }

    index.set(component.name, {
      component,
      order,
      tokensByProperty: new Map((component.tokens ?? []).map((token) => [token.property, token]))
    });
  });

  return index;
};

const implementationForNode = (
  node: DesignAstNode,
  componentsByName: ReadonlyMap<string, IndexedImplementationComponent>
): IndexedImplementationComponent | undefined => {
  const possibleNames = [
    node.name,
    node.kind === "component" ? node.component.targetComponentName : undefined,
    node.kind === "component" ? node.component.figmaComponentName : undefined
  ].filter((name): name is string => Boolean(name));

  return possibleNames.reduce<IndexedImplementationComponent | undefined>((bestMatch, name) => {
    const candidate = componentsByName.get(name);
    if (!candidate) {
      return bestMatch;
    }

    return !bestMatch || candidate.order < bestMatch.order ? candidate : bestMatch;
  }, undefined);
};

const implementationStatus = (
  designTokenName: string,
  implementation: ImplementedComponent | undefined,
  implementationToken: ImplementedComponent["tokens"] extends readonly (infer T)[] | undefined
    ? T | undefined
    : never
): TokenInspectionReference["implementationStatus"] => {
  if (!implementation) {
    return "not-compared";
  }
  if (!implementationToken) {
    return "missing";
  }

  return implementationToken.name === designTokenName ? "match" : "mismatch";
};

const tokenDiff = (
  before: Record<string, string>,
  after: Record<string, string>
): readonly TokenSyncDiff[] => {
  const tokens = Array.from(new Set([...Object.keys(before), ...Object.keys(after)])).sort();
  return tokens.flatMap<TokenSyncDiff>((token) => {
    if (!(token in before)) {
      return [{ token, after: after[token], kind: "added" as const }];
    }
    if (!(token in after)) {
      return [{ token, before: before[token], kind: "removed" as const }];
    }
    if (before[token] !== after[token]) {
      return [{ token, before: before[token], after: after[token], kind: "changed" as const }];
    }

    return [];
  });
};

const bodyDiff = (before: string | undefined, after: string): readonly PublishReviewDiff[] => {
  if (before === undefined) {
    return [{ kind: "added", path: "body", after }];
  }
  if (before === after) {
    return [];
  }

  return [{ kind: "changed", path: "body", before, after }];
};

const tokensFromDesignAst = (designAst: DesignAst): Record<string, string> =>
  Object.fromEntries(
    flattenDesignNodes(designAst.roots).flatMap((node) =>
      node.tokens.map((token) => [token.name, token.fallbackValue ?? token.name] as const)
    )
  );

const attributeValue = (value: string | number | boolean): string =>
  typeof value === "string" ? `"${escapeAttribute(value)}"` : `{${String(value)}}`;

const escapeAttribute = (value: string): string => value.replace(/"/g, "&quot;");

const escapeText = (value: string): string =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
