import type { CodegenFramework, ComponentMap } from "@core/codegen/ComponentMap";
import type { ImplementationAst } from "@core/implementation/ImplementationAst";
import type { SelectionSnapshot } from "@core/figma/SelectionSnapshot";

export interface GeneratedSnippet {
  readonly title: string;
  readonly language: "CSS" | "DART" | "HTML" | "JSON" | "RAZOR" | "SCSS" | "TYPESCRIPT" | "XML";
  readonly code: string;
  readonly framework: CodegenFramework;
  readonly fileExtension:
    | ".astro"
    | ".component.ts"
    | ".dart"
    | ".html"
    | ".module.css"
    | ".razor"
    | ".scss"
    | ".schema.json"
    | ".stories.tsx"
    | ".svelte"
    | ".tokens.json"
    | ".ts"
    | ".tsx"
    | ".vue"
    | ".xaml";
  readonly imports: readonly string[];
  readonly sourceNodeIds: readonly string[];
}

export interface CodegenRequest {
  readonly framework: CodegenFramework;
  readonly snapshot: SelectionSnapshot;
  readonly componentMap: ComponentMap;
  readonly designAst?: DesignAst;
}

export interface DesignAst {
  readonly sourceNodeIds: readonly string[];
  readonly roots: readonly DesignAstNode[];
  readonly warnings: readonly DesignAstWarning[];
}

export type DesignAstNode =
  | DesignComponentNode
  | DesignElementNode
  | DesignLayoutNode
  | DesignTextNode;

export interface DesignAstNodeBase {
  readonly id: string;
  readonly kind: "component" | "element" | "layout" | "text";
  readonly name: string;
  readonly sourceType: string;
  readonly constraints?: DesignConstraints;
  readonly resizing?: DesignResizing;
  readonly tokens: readonly DesignTokenReference[];
  readonly children: readonly DesignAstNode[];
}

export interface DesignComponentNode extends DesignAstNodeBase {
  readonly kind: "component";
  readonly component: DesignComponentIdentity;
  readonly layout?: DesignLayout;
}

export interface DesignElementNode extends DesignAstNodeBase {
  readonly kind: "element";
}

export interface DesignLayoutNode extends DesignAstNodeBase {
  readonly kind: "layout";
  readonly layout: DesignLayout;
}

export interface DesignTextNode extends DesignAstNodeBase {
  readonly kind: "text";
  readonly text: {
    readonly content: string;
  };
}

export interface DesignComponentIdentity {
  readonly figmaComponentName: string;
  readonly targetComponentName?: string;
  readonly framework?: CodegenFramework;
  readonly defaultProps?: Record<string, string | number | boolean>;
  readonly props?: Record<string, string | number | boolean>;
  readonly variants?: readonly DesignVariant[];
  readonly states?: readonly DesignInteractionState[];
}

export interface DesignVariant {
  readonly name: string;
  readonly value: string | number | boolean;
}

export interface DesignInteractionState {
  readonly name: string;
  readonly value: string | number | boolean;
}

export interface DesignLayout {
  readonly direction: "column" | "grid" | "none" | "row";
  readonly gap?: number;
  readonly padding: {
    readonly top: number;
    readonly right: number;
    readonly bottom: number;
    readonly left: number;
  };
  readonly primaryAxisAlign?: string;
  readonly counterAxisAlign?: string;
}

export interface DesignConstraints {
  readonly horizontal: string;
  readonly vertical: string;
}

export interface DesignResizing {
  readonly horizontal?: string;
  readonly vertical?: string;
  readonly grow?: number;
  readonly align?: string;
  readonly positioning?: string;
}

export interface DesignTokenReference {
  readonly property: string;
  readonly name: string;
  readonly fallbackValue?: string;
}

export interface DesignAstWarning {
  readonly nodeId: string;
  readonly kind: "ambiguous-layout" | "missing-token" | "unmapped-component" | "unsupported-variant";
  readonly message: string;
}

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
  readonly artifactKind:
    | "comment"
    | "design-spec"
    | "documentation"
    | "snippet"
    | "status"
    | "token-artifact";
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

export interface LocalPreviewHandoffPackageResponse {
  readonly assetKey?: string;
  readonly detail: string;
  readonly jobId?: string;
  readonly statusLabel: "Saved locally";
  readonly usageEventId: string;
}
