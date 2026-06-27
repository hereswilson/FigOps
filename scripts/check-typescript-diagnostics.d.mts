export interface TypeScriptDiagnosticBudgets {
  readonly files: number;
  readonly types: number;
  readonly instantiations: number;
  readonly memoryUsedK: number;
  readonly checkTimeMs: number;
  readonly totalTimeMs: number;
}

export type TypeScriptDiagnosticRegressionThresholds = TypeScriptDiagnosticBudgets;

export interface TypeScriptDiagnosticTarget {
  readonly label: string;
  readonly project?: string;
}

export interface TypeScriptDiagnosticMetrics {
  readonly files?: number;
  readonly types?: number;
  readonly instantiations?: number;
  readonly memoryUsedK?: number;
  readonly checkTimeMs?: number;
  readonly totalTimeMs?: number;
}

export interface TypeScriptDiagnosticFinding {
  readonly metric: string;
  readonly severity: "error" | "warning";
  readonly actual?: number;
  readonly allowed?: number;
  readonly baseline?: number;
  readonly budget?: number;
  readonly threshold?: number;
  readonly message: string;
}

export interface TypeScriptDiagnosticBaselineTarget {
  readonly metrics: TypeScriptDiagnosticMetrics;
}

export interface TypeScriptDiagnosticBaseline {
  readonly version?: number;
  readonly updatedAt?: string;
  readonly regressionThresholds?: Partial<TypeScriptDiagnosticRegressionThresholds>;
  readonly targets?: Record<string, TypeScriptDiagnosticBaselineTarget>;
  readonly metrics?: TypeScriptDiagnosticMetrics;
}

export interface TypeScriptDiagnosticsEvaluationOptions {
  readonly warningBudgets?: TypeScriptDiagnosticBudgets;
  readonly baseline?: TypeScriptDiagnosticBaseline | TypeScriptDiagnosticBaselineTarget | TypeScriptDiagnosticMetrics;
  readonly regressionThresholds?: TypeScriptDiagnosticRegressionThresholds;
}

export interface TypeScriptDiagnosticsReportOptions extends TypeScriptDiagnosticsEvaluationOptions {
  readonly budgets?: TypeScriptDiagnosticBudgets;
}

export interface TypeScriptSourceFile {
  readonly path: string;
  readonly content: string;
}

export interface TypeScriptSourceComplexityHint {
  readonly id: string;
  readonly count: number;
  readonly weight: number;
  readonly score: number;
  readonly message: string;
}

export interface TypeScriptSourceComplexityHotspot {
  readonly path: string;
  readonly lineCount: number;
  readonly score: number;
  readonly hints: readonly TypeScriptSourceComplexityHint[];
}

export interface TypeScriptSourceComplexityTotals {
  readonly files: number;
  readonly linesOfTypeScript: number;
  readonly sourceFilesWithHints: number;
  readonly recursiveReadonlyApiDtoUses: number;
  readonly effectSchemaDerivedTypes: number;
  readonly constSatisfiesUses: number;
  readonly generatedOpenApiImports: number;
  readonly generatedOpenApiFiles: number;
  readonly generatedOpenApiLines: number;
}

export interface TypeScriptSourceComplexityReport {
  readonly totals: TypeScriptSourceComplexityTotals;
  readonly hotspots: readonly TypeScriptSourceComplexityHotspot[];
}

export interface TypeScriptDiagnosticReport {
  readonly ok: boolean;
  readonly baseline?: TypeScriptDiagnosticMetrics;
  readonly budgets: TypeScriptDiagnosticBudgets;
  readonly warningBudgets: TypeScriptDiagnosticBudgets;
  readonly regressionThresholds: TypeScriptDiagnosticRegressionThresholds;
  readonly metrics: TypeScriptDiagnosticMetrics;
  readonly findings: readonly TypeScriptDiagnosticFinding[];
  readonly sourceComplexity?: TypeScriptSourceComplexityReport;
}

export interface TypeScriptDiagnosticTargetOutput {
  readonly label: string;
  readonly output: string;
  readonly sourceFiles?: readonly TypeScriptSourceFile[];
}

export interface TypeScriptDiagnosticTargetReport extends TypeScriptDiagnosticReport {
  readonly label: string;
}

export interface TypeScriptWorkspaceDiagnosticReport {
  readonly ok: boolean;
  readonly targets: readonly TypeScriptDiagnosticTargetReport[];
}

export declare const defaultTypeScriptDiagnosticBudgets: TypeScriptDiagnosticBudgets;

export declare const defaultTypeScriptDiagnosticWarningBudgets: TypeScriptDiagnosticBudgets;

export declare const defaultTypeScriptDiagnosticRegressionThresholds: TypeScriptDiagnosticRegressionThresholds;

export declare const defaultTypeScriptDiagnosticBaselinePath: string;

export declare const defaultTypeScriptDiagnosticTargets: readonly TypeScriptDiagnosticTarget[];

export declare const parseTypeScriptExtendedDiagnostics: (
  output: string
) => TypeScriptDiagnosticMetrics;

export declare const evaluateTypeScriptDiagnostics: (
  metrics: TypeScriptDiagnosticMetrics,
  budgets?: TypeScriptDiagnosticBudgets,
  options?: TypeScriptDiagnosticsEvaluationOptions
) => TypeScriptDiagnosticReport;

export declare const buildTypeScriptSourceComplexityHints: (
  sourceFiles: readonly TypeScriptSourceFile[]
) => TypeScriptSourceComplexityReport;

export declare const collectTypeScriptSourceFiles: (
  roots?: readonly string[],
  basePath?: string
) => TypeScriptSourceFile[];

export declare const buildTypeScriptDiagnosticsReport: (
  output: string,
  budgetsOrOptions?: TypeScriptDiagnosticBudgets | TypeScriptDiagnosticsReportOptions,
  sourceFiles?: readonly TypeScriptSourceFile[]
) => TypeScriptDiagnosticReport;

export declare const buildTypeScriptWorkspaceDiagnosticsReport: (
  targetOutputs: readonly TypeScriptDiagnosticTargetOutput[],
  budgetsOrOptions?: TypeScriptDiagnosticBudgets | TypeScriptDiagnosticsReportOptions
) => TypeScriptWorkspaceDiagnosticReport;

export declare const loadTypeScriptDiagnosticsBaseline: (
  path?: string,
  basePath?: string
) => TypeScriptDiagnosticBaseline | undefined;

export declare const buildTypeScriptDiagnosticsBaseline: (
  workspaceReport: TypeScriptWorkspaceDiagnosticReport
) => Required<Pick<TypeScriptDiagnosticBaseline, "version" | "updatedAt" | "regressionThresholds" | "targets">>;

export declare const buildTypeScriptDiagnosticsCompilerArgs: (
  target?: Partial<TypeScriptDiagnosticTarget>
) => string[];

export declare const valueAfterFlag: (
  args: readonly string[],
  flag: string
) => string | undefined;

export declare const optionalPathFlagValue: (
  args: readonly string[],
  flag: string,
  defaultPath: string
) => string | undefined;

export declare const scriptPath: string;
