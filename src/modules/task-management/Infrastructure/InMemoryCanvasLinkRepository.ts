import type { CanvasLinkRepository } from "../Domain/TaskPorts";
import type { TrackedItem } from "../Domain/TrackedItem";

export class InMemoryCanvasLinkRepository implements CanvasLinkRepository {
  private readonly links = new Map<string, TrackedItem>();

  async linkSelection(request: Parameters<CanvasLinkRepository["linkSelection"]>[0]): Promise<void> {
    request.snapshot.selectedNodeIds.forEach((nodeId) => this.links.set(nodeId, request.item));
  }

  async getLinkedTask(
    request: Parameters<CanvasLinkRepository["getLinkedTask"]>[0]
  ): Promise<TrackedItem | null> {
    const item = this.links.get(request.selectedNodeId) ?? null;
    if (!item || (request.provider && item.provider !== request.provider)) {
      return null;
    }

    return item;
  }

  async syncStatus(request: Parameters<CanvasLinkRepository["syncStatus"]>[0]): Promise<void> {
    request.snapshot.selectedNodeIds.forEach((nodeId) => this.links.set(nodeId, request.item));
  }

  linkedItemIds(): readonly string[] {
    return [...new Set([...this.links.values()].map((item) => item.id))];
  }
}
