import { queryOptions } from "@tanstack/react-query";
import type { PluginBridgeClient } from "@core/plugin-bridge/PluginBridge";
import { figOpsQueryKeys } from "@core/ui/queryKeys";
import { GetSelectionSnapshotQuery } from "@modules/code-generation/PublicAPI";
import {
  GetLinkedTaskQuery,
  GetOutboxReadModelQuery
} from "@modules/task-management/PublicAPI";

export const workflowOutboxQueryOptions = (bridge: PluginBridgeClient) =>
  queryOptions({
    queryKey: figOpsQueryKeys.task.outbox,
    queryFn: () => bridge.send(new GetOutboxReadModelQuery())
  });

export const workflowSelectionQueryOptions = (bridge: PluginBridgeClient) =>
  queryOptions({
    queryKey: figOpsQueryKeys.codegen.selection,
    queryFn: () => bridge.send(new GetSelectionSnapshotQuery())
  });

export const workflowLinkedTaskQueryOptions = (
  bridge: PluginBridgeClient,
  selectedNodeId: string | null
) => {
  const normalizedSelectedNodeId = selectedNodeId ?? "";

  return queryOptions({
    queryKey: figOpsQueryKeys.task.linkedTask(normalizedSelectedNodeId),
    queryFn: () => bridge.send(new GetLinkedTaskQuery(normalizedSelectedNodeId)),
    enabled: normalizedSelectedNodeId.length > 0
  });
};
