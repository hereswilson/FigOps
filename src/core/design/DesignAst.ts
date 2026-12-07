import type { CodegenFramework } from "@core/codegen/ComponentMap";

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
