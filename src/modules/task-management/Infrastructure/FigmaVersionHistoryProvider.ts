import type { VersionHistoryProvider, VersionSnapshot } from "../Domain/TaskPorts";

export class FigmaVersionHistoryProvider implements VersionHistoryProvider {
  async saveVersionSnapshot(
    request: Parameters<VersionHistoryProvider["saveVersionSnapshot"]>[0]
  ): Promise<VersionSnapshot> {
    const result = await figma.saveVersionHistoryAsync(request.title, request.description);
    return { id: result.id };
  }
}
