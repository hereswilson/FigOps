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
