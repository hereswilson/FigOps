import type { ImplementationAst } from "@core/implementation/ImplementationAst";
import type { DesignAst } from "../Domain/DesignAst";
import {
  inspectDesignTokens,
  type ArtifactBundle,
  type TokenInspectionReadModel
} from "../Domain/CompetitiveHandoffFeatures";

export interface BuildTokenInspectionRequest {
  readonly designAst: DesignAst;
  readonly implementationAst?: ImplementationAst;
}

export class BuildTokenInspectionReadModelUseCase {
  execute(request: BuildTokenInspectionRequest): TokenInspectionReadModel {
    return inspectDesignTokens(request.designAst, {
      ...(request.implementationAst ? { implementationAst: request.implementationAst } : {})
    });
  }
}

export class BuildArtifactBundleUseCase {
  execute(bundle: ArtifactBundle): ArtifactBundle {
    return bundle;
  }
}
