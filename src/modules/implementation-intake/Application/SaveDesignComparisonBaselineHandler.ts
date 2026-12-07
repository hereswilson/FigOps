import type { Mediator } from "@core/messaging/Mediator";
import { GetDesignAstQuery } from "@modules/code-generation/PublicAPI/messages";
import type { DesignComparisonHistory } from "../Domain/DesignComparisonHistory";

export class SaveDesignComparisonBaselineHandler {
  constructor(private readonly mediator: Mediator, private readonly history: DesignComparisonHistory) {}

  async handle(): Promise<void> {
    const ast = await this.mediator.send(new GetDesignAstQuery());
    if (ast.sourceNodeIds.length === 0) throw new Error("Select a frame or component before saving a comparison baseline.");
    await this.history.save(ast);
  }
}
