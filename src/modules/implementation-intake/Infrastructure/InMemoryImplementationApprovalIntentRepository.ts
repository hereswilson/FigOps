import type {
  ImplementationApprovalIntent,
  ImplementationApprovalIntentRepository
} from "../Domain/ImplementationAst";

export class InMemoryImplementationApprovalIntentRepository
  implements ImplementationApprovalIntentRepository
{
  private readonly intents: ImplementationApprovalIntent[] = [];

  async save(intent: ImplementationApprovalIntent): Promise<ImplementationApprovalIntent> {
    this.intents.push(intent);
    return intent;
  }

  async list(): Promise<readonly ImplementationApprovalIntent[]> {
    return [...this.intents];
  }
}
