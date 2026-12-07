import type { Query, Command } from "@core/messaging/contracts";
import type { SelectionSnapshot } from "@core/figma/SelectionSnapshot";
import type { CodegenFramework } from "@core/codegen/ComponentMap";
import type {
  GeneratedSnippet,
  DesignAst,
  HandoffPreparationReadModel,
  LocalPreviewHandoffPackageResponse
} from "./contracts";

export const CodegenMessageTypes = {
  generateSnippet: "codegen.generateSnippet",
  getHandoffPreparation: "codegen.getHandoffPreparation",
  getSelectionSnapshot: "codegen.getSelectionSnapshot",
  getDesignAst: "codegen.getDesignAst",
  saveLocalPreviewHandoffPackage: "codegen.saveLocalPreviewHandoffPackage",
  setFramework: "codegen.setFramework"
} as const;

export class GenerateSnippetQuery implements Query<GeneratedSnippet> {
  readonly type = CodegenMessageTypes.generateSnippet;
  readonly __response?: GeneratedSnippet;

  constructor(
    readonly framework?: CodegenFramework,
    readonly snapshot?: SelectionSnapshot
  ) {}
}

export class GetSelectionSnapshotQuery implements Query<SelectionSnapshot> {
  readonly type = CodegenMessageTypes.getSelectionSnapshot;
  readonly __response?: SelectionSnapshot;
}

export class GetDesignAstQuery implements Query<DesignAst> {
  readonly type = CodegenMessageTypes.getDesignAst;
  readonly __response?: DesignAst;
}

export class GetHandoffPreparationQuery implements Query<HandoffPreparationReadModel> {
  readonly type = CodegenMessageTypes.getHandoffPreparation;
  readonly __response?: HandoffPreparationReadModel;

  constructor(
    readonly framework?: CodegenFramework,
    readonly snapshot?: SelectionSnapshot
  ) {}
}

export class SetCodegenFrameworkCommand implements Command<void> {
  readonly type = CodegenMessageTypes.setFramework;
  readonly __response?: void;

  constructor(readonly framework: CodegenFramework) {}
}

export class SaveLocalPreviewHandoffPackageCommand
  implements Command<LocalPreviewHandoffPackageResponse>
{
  readonly type = CodegenMessageTypes.saveLocalPreviewHandoffPackage;
  readonly __response?: LocalPreviewHandoffPackageResponse;

  constructor(
    readonly artifactText: string,
    readonly payloadSummary: string,
    readonly fileName = "handoff-preview.md",
    readonly targetProvider?: string
  ) {}
}
