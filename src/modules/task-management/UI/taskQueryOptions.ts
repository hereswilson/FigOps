import { queryOptions } from "@tanstack/react-query";
import type { PluginBridgeClient } from "@core/plugin-bridge/PluginBridge";
import { figOpsQueryKeys } from "@core/ui/queryKeys";
import {
  GetLocalAuditTimelineQuery,
  GetOutboxReadModelQuery,
  GetSprintCoverageQuery,
  GetTaskPanelReadModelQuery
} from "../PublicAPI/messages";

export const taskPanelQueryOptions = (
  bridge: PluginBridgeClient,
  itemId: string | null
) => {
  const normalizedItemId = itemId ?? "";

  return queryOptions({
    queryKey: figOpsQueryKeys.task.panel(normalizedItemId),
    queryFn: () => bridge.send(new GetTaskPanelReadModelQuery(normalizedItemId)),
    enabled: normalizedItemId.length > 0
  });
};

export const sprintCoverageQueryOptions = (
  bridge: PluginBridgeClient,
  sprintName: string | null
) => {
  const normalizedSprintName = sprintName ?? "";

  return queryOptions({
    queryKey: figOpsQueryKeys.task.sprintCoverage(normalizedSprintName),
    queryFn: () => bridge.send(new GetSprintCoverageQuery(normalizedSprintName)),
    enabled: normalizedSprintName.length > 0
  });
};

export const taskOutboxQueryOptions = (bridge: PluginBridgeClient) =>
  queryOptions({
    queryKey: figOpsQueryKeys.task.outbox,
    queryFn: () => bridge.send(new GetOutboxReadModelQuery())
  });

export const localAuditTimelineQueryOptions = (
  bridge: PluginBridgeClient,
  fileKey = "current-file"
) =>
  queryOptions({
    queryKey: figOpsQueryKeys.task.auditTimeline(fileKey),
    queryFn: () => bridge.send(new GetLocalAuditTimelineQuery())
  });
