import type {
  ApproveDesignUpdateCommand,
  CompareImplementationQuery
} from "../PublicAPI/messages";
import {
  compareImplementationToDesign,
  type ImplementationApprovalIntent,
  type ImplementationApprovalIntentRepository,
  type ImplementationComparisonResult,
  type ImplementationParser
} from "../Domain/ImplementationAst";

export class CompareImplementationHandler {
  constructor(
    private readonly parser: ImplementationParser,
    private readonly publishComparison?: (result: ImplementationComparisonResult) => Promise<void> | void
  ) {}

  async handle(query: CompareImplementationQuery): Promise<ImplementationComparisonResult> {
    const implementationAst = this.parser.parse({
      sourceId: query.sourceId,
      sourceKind: query.sourceKind,
      source: query.source
    });
    const result = compareImplementationToDesign(query.designAst, implementationAst);

    await this.publishComparison?.(result);
    return result;
  }
}

export class ApproveDesignUpdateHandler {
  constructor(
    private readonly repository: ImplementationApprovalIntentRepository,
    private readonly publishIntent?: (intent: ImplementationApprovalIntent) => Promise<void> | void
  ) {}

  async handle(command: ApproveDesignUpdateCommand): Promise<ImplementationApprovalIntent> {
    const intent: ImplementationApprovalIntent = {
      differenceId: command.differenceId,
      action: command.action,
      ...(command.note ? { note: command.note } : {})
    };
    const saved = await this.repository.save(intent);
    await this.publishIntent?.(saved);
    return saved;
  }
}
