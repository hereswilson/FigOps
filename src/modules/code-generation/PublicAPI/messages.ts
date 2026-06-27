import type { Query, Command } from "@core/messaging/contracts";
import type { SelectionSnapshot } from "@core/figma/SelectionSnapshot";
import type { CodegenFramework } from "@core/codegen/ComponentMap";
import type { GeneratedSnippet, HandoffPreparationReadModel } from "./contracts";

export const CodegenMessageTypes = {
  generateSnippet: "codegen.generateSnippet",
  getHandoffPreparation: "codegen.getHandoffPreparation",
  getSelectionSnapshot: "codegen.getSelectionSnapshot",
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
