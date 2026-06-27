import type { ComponentMap } from "@core/codegen/ComponentMap";
import type { SelectionSnapshot } from "@core/figma/SelectionSnapshot";
import type { DesignAstBuilder } from "../Domain/CodegenTypes";
import { buildDesignAst, type DesignAst } from "../Domain/DesignAst";

export class FigmaSelectionSnapshotAstAdapter implements DesignAstBuilder {
  build(snapshot: SelectionSnapshot, componentMap: ComponentMap): DesignAst {
    return buildDesignAst(snapshot, componentMap);
  }
}
