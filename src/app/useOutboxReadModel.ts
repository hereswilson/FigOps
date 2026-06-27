import { useQuery } from "@tanstack/react-query";
import type { TaskOutboxReadModelDto } from "@modules/task-management/PublicAPI";
import type { PluginBridgeClient } from "@core/plugin-bridge/PluginBridge";
import { workflowOutboxQueryOptions } from "./workflowQueryOptions";

const emptyOutboxReadModel: TaskOutboxReadModelDto = {
  entries: [],
  hasQueuedWrites: false,
  openPluginToSyncMessage:
    "Open this Figma file and run the plugin to retry pending sync items."
};

const maxOpenPluginMessageLength = 180;

export const useOutboxReadModel = (bridge: PluginBridgeClient): TaskOutboxReadModelDto => {
  const query = useQuery(workflowOutboxQueryOptions(bridge));

  return normalizeOutboxReadModel(query.data);
};

export const normalizeOutboxReadModel = (
  model: Partial<TaskOutboxReadModelDto> | null | undefined
): TaskOutboxReadModelDto => ({
  entries: Array.isArray(model?.entries) ? model.entries : [],
  hasQueuedWrites: Boolean(model?.hasQueuedWrites),
  openPluginToSyncMessage:
    typeof model?.openPluginToSyncMessage === "string"
      ? safeOpenPluginMessage(model.openPluginToSyncMessage)
      : emptyOutboxReadModel.openPluginToSyncMessage
});

const safeOpenPluginMessage = (message: string): string => {
  const redacted = message
    .replace(/\b(?:token|pat|password|secret|apiKey|api_token)=\S+/gi, "$1=[redacted]")
    .replace(/\s+/g, " ")
    .trim();

  if (redacted.length <= maxOpenPluginMessageLength) {
    return redacted;
  }

  return `${redacted.slice(0, maxOpenPluginMessageLength - 3).trimEnd()}...`;
};
