import type {
  ComponentMap,
  ComponentMapStorybookLink
} from "@core/codegen/ComponentMap";
import type { DesignAst } from "@core/design/DesignAst";

export interface ImplementationAst {
  readonly sourceId: string;
  readonly components: readonly ImplementedComponent[];
}

export interface ImplementedComponent {
  readonly id: string;
  readonly name: string;
  readonly props?: Record<string, string | number | boolean>;
  readonly tokens?: readonly ImplementedToken[];
  readonly layout?: ImplementedLayout;
  readonly states?: readonly ImplementedState[];
  readonly children?: readonly ImplementedComponent[];
}

export interface ImplementedToken {
  readonly property: string;
  readonly name: string;
  readonly value?: string;
}

export interface ImplementedLayout {
  readonly direction?: string;
  readonly gap?: number;
  readonly resizing?: ImplementedResizing;
}

export interface ImplementedResizing {
  readonly horizontal?: string;
  readonly vertical?: string;
  readonly grow?: number;
  readonly align?: string;
  readonly positioning?: string;
}

export interface ImplementedState {
  readonly name: string;
  readonly value: string | number | boolean;
}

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

export interface ComponentWorkbenchReadModel {
  readonly workbench: ComponentMapWorkbenchModel;
  readonly playground: readonly ComponentPlaygroundRow[];
  readonly responsivePackage: ResponsiveHandoffPackage;
  readonly versionComparison?: DesignChangeComparisonReadModel;
}
