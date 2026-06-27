import type { SelectionSnapshot } from "@core/figma/SelectionSnapshot";
import type { CodegenFramework, ComponentMap } from "@core/codegen/ComponentMap";
import type { DesignAst } from "./DesignAst";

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

export interface ICodeCompiler {
  readonly framework: CodegenFramework;
  compile(request: CodegenRequest): GeneratedSnippet;
}

export interface CompilerFactory {
  getCompiler(framework: CodegenFramework): ICodeCompiler;
}

export interface ComponentMapProvider {
  getComponentMap(): Promise<ComponentMap>;
}

export interface CodegenSelectionProvider {
  getCurrentSelection(): Promise<SelectionSnapshot>;
}

export interface DesignAstBuilder {
  build(snapshot: SelectionSnapshot, componentMap: ComponentMap): DesignAst;
}
