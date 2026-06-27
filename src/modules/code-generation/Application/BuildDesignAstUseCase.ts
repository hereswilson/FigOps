import type { SelectionSnapshot } from "@core/figma/SelectionSnapshot";
import type {
  CodegenSelectionProvider,
  ComponentMapProvider,
  DesignAstBuilder
} from "../Domain/CodegenTypes";
import type { DesignAst } from "../Domain/DesignAst";

export class BuildDesignAstUseCase {
  constructor(
    private readonly selectionProvider: CodegenSelectionProvider,
    private readonly componentMapProvider: ComponentMapProvider,
    private readonly astBuilder: DesignAstBuilder
  ) {}

  async execute(snapshot?: SelectionSnapshot): Promise<DesignAst> {
    const snapshotPromise = snapshot
      ? Promise.resolve(snapshot)
      : this.selectionProvider.getCurrentSelection();
    const [resolvedSnapshot, componentMap] = await Promise.all([
      snapshotPromise,
      this.componentMapProvider.getComponentMap()
    ]);

    return this.astBuilder.build(resolvedSnapshot, componentMap);
  }
}
