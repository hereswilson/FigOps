export interface SelectionSnapshot {
  readonly selectedNodeIds: readonly string[];
  readonly nodes: readonly SelectionNodeSnapshot[];
}

export interface SelectionNodeSnapshot {
  readonly id: string;
  readonly name: string;
  readonly type: string;
  readonly text?: string;
  readonly componentName?: string;
  readonly children?: readonly SelectionNodeSnapshot[];
  readonly fills?: readonly PaintSnapshot[];
  readonly boundVariables?: Record<string, string | readonly string[]>;
  readonly componentProperties?: Record<string, ComponentPropertySnapshot>;
  readonly constraints?: ConstraintSnapshot;
  readonly layoutMode?: "NONE" | "HORIZONTAL" | "VERTICAL" | "GRID";
  readonly itemSpacing?: number;
  readonly paddingTop?: number;
  readonly paddingRight?: number;
  readonly paddingBottom?: number;
  readonly paddingLeft?: number;
  readonly primaryAxisAlignItems?: string;
  readonly counterAxisAlignItems?: string;
  readonly layoutSizingHorizontal?: string;
  readonly layoutSizingVertical?: string;
  readonly layoutGrow?: number;
  readonly layoutAlign?: string;
  readonly layoutPositioning?: string;
}

export interface ComponentPropertySnapshot {
  readonly type: string;
  readonly value: string | number | boolean;
}

export interface ConstraintSnapshot {
  readonly horizontal: string;
  readonly vertical: string;
}

export interface PaintSnapshot {
  readonly type: string;
  readonly color?: {
    readonly r: number;
    readonly g: number;
    readonly b: number;
    readonly a?: number;
  };
}

export const emptySelectionSnapshot = (): SelectionSnapshot => ({
  selectedNodeIds: [],
  nodes: []
});
