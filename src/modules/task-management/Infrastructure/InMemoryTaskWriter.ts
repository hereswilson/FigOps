import type { ITaskTrackerWriter } from "../Domain/TaskPorts";

export interface RecordedWrite {
  readonly kind: "comment" | "handoff-status" | "design-spec";
  readonly itemId: string;
  readonly payload: unknown;
}

export class InMemoryTaskWriter implements ITaskTrackerWriter {
  readonly writes: RecordedWrite[] = [];

  async addComment(request: Parameters<ITaskTrackerWriter["addComment"]>[0]): Promise<boolean> {
    this.writes.push({
      kind: "comment",
      itemId: request.itemId,
      payload: request.markdownMessage
    });
    return true;
  }

  async pushHandoffStatus(
    request: Parameters<ITaskTrackerWriter["pushHandoffStatus"]>[0]
  ): Promise<boolean> {
    this.writes.push({
      kind: "handoff-status",
      itemId: request.itemId,
      payload: request.status
    });
    return true;
  }

  async pushDesignSpec(
    request: Parameters<ITaskTrackerWriter["pushDesignSpec"]>[0]
  ): Promise<boolean> {
    this.writes.push({
      kind: "design-spec",
      itemId: request.itemId,
      payload: {
        markdownSpec: request.markdownSpec,
        designTokens: request.designTokens
      }
    });
    return true;
  }
}
