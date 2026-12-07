import type { DesignAst } from "@core/design/DesignAst";
import type { DesignChangeComparisonReadModel } from "./ComponentMapWorkbench";

export interface DesignComparisonHistory {
  compare(designAst: DesignAst): Promise<DesignChangeComparisonReadModel>;
  save(designAst: DesignAst): Promise<void>;
}

export interface DesignComparisonBaseline {
  readonly handoffId: string;
  readonly createdAt: string;
  readonly tokens: Readonly<Record<string, string>>;
  readonly layouts: Readonly<Record<string, { readonly direction?: string; readonly gap?: number }>>;
  readonly componentMap: Readonly<Record<string, string>>;
}

export interface DesignBaselineCompiler {
  build(ast: DesignAst, createdAt: string): DesignComparisonBaseline;
  compare(ast: DesignAst, baseline: DesignComparisonBaseline): DesignChangeComparisonReadModel;
}
