import type { Command, Event, Query } from "@core/messaging/contracts";
import type { DesignAst } from "@core/design/DesignAst";
import type {
  ComponentWorkbenchReadModel,
  DesignerApprovalAction,
  ImplementationApprovalIntent,
  ImplementationComparisonResult,
  ImplementationParserRequest
} from "./contracts";

export const ImplementationIntakeMessageTypes = {
  compareImplementation: "implementationIntake.compareImplementation",
  getComponentWorkbench: "implementationIntake.getComponentWorkbench",
  approveDesignUpdate: "implementationIntake.approveDesignUpdate",
  saveDesignComparisonBaseline: "implementationIntake.saveDesignComparisonBaseline",
  implementationCompared: "implementationIntake.implementationCompared"
} as const;

export class SaveDesignComparisonBaselineCommand implements Command<void> {
  readonly type = ImplementationIntakeMessageTypes.saveDesignComparisonBaseline;
  readonly __response?: void;
}

export class CompareImplementationQuery implements Query<ImplementationComparisonResult> {
  readonly type = ImplementationIntakeMessageTypes.compareImplementation;
  readonly __response?: ImplementationComparisonResult;

  constructor(
    readonly designAst: DesignAst,
    readonly source: string,
    readonly sourceKind: ImplementationParserRequest["sourceKind"] = "jsx",
    readonly sourceId = "implementation-source"
  ) {}
}

export class ApproveDesignUpdateCommand implements Command<ImplementationApprovalIntent> {
  readonly type = ImplementationIntakeMessageTypes.approveDesignUpdate;
  readonly __response?: ImplementationApprovalIntent;

  constructor(
    readonly differenceId: string,
    readonly action: DesignerApprovalAction,
    readonly note?: string
  ) {}
}

export class GetComponentWorkbenchQuery implements Query<ComponentWorkbenchReadModel> {
  readonly type = ImplementationIntakeMessageTypes.getComponentWorkbench;
  readonly __response?: ComponentWorkbenchReadModel;

  constructor(
    readonly designAst: DesignAst,
    readonly source: string,
    readonly sourceKind: ImplementationParserRequest["sourceKind"] = "jsx",
    readonly sourceId = "implementation-source",
    readonly generatedExamples: Readonly<Record<string, string>> = {}
  ) {}
}

export class ImplementationComparedEvent implements Event {
  readonly type = ImplementationIntakeMessageTypes.implementationCompared;

  constructor(readonly result: ImplementationComparisonResult) {}
}
