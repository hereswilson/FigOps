import type { Event } from "@core/messaging/contracts";
import { match } from "ts-pattern";
import type { ValueOf } from "type-fest";
import { figOpsQueryKeys } from "./queryKeys";

interface QueryInvalidationClient {
  invalidateQueries(request: { readonly queryKey: readonly unknown[] }): unknown;
}

const queryInvalidationEventTypes = {
  settingsUpdated: "settings.updated",
  taskAuditTimelineUpdated: "task.auditTimelineUpdated",
  taskBranchLinked: "task.branchLinked",
  taskCanvasStatusSynced: "task.canvasStatusSynced",
  taskCommentAdded: "task.commentAdded",
  taskDesignSpecPushed: "task.designSpecPushed",
  taskHandoffStatusPushed: "task.handoffStatusPushed",
  taskOutboxUpdated: "task.outboxUpdated",
  taskSelectionLinked: "task.selectionLinked"
} as const;

type QueryInvalidationEventType = ValueOf<typeof queryInvalidationEventTypes>;

type QueryInvalidationEvent = ValueOf<{
  [key in keyof typeof queryInvalidationEventTypes]: Readonly<{
    type: (typeof queryInvalidationEventTypes)[key];
  }>;
}>;

const queryInvalidationEventTypeValues = Object.values(
  queryInvalidationEventTypes
) as readonly QueryInvalidationEventType[];

export const queryKeysForFigOpsEvent = (event: Event): readonly (readonly unknown[])[] => {
  if (!isQueryInvalidationEvent(event)) {
    return [];
  }

  return match(event)
    .with({ type: queryInvalidationEventTypes.settingsUpdated }, () => [
      figOpsQueryKeys.settings.active,
      figOpsQueryKeys.settings.panel
    ])
    .with({ type: queryInvalidationEventTypes.taskBranchLinked }, () => [
      figOpsQueryKeys.task.developmentFeed(itemIdFor(event)),
      figOpsQueryKeys.task.panel(itemIdFor(event))
    ])
    .with({ type: queryInvalidationEventTypes.taskAuditTimelineUpdated }, () => [
      figOpsQueryKeys.task.auditTimeline(fileKeyFor(event))
    ])
    .with({ type: queryInvalidationEventTypes.taskOutboxUpdated }, () => [
      figOpsQueryKeys.task.outbox
    ])
    .with(
      { type: queryInvalidationEventTypes.taskCanvasStatusSynced },
      { type: queryInvalidationEventTypes.taskCommentAdded },
      { type: queryInvalidationEventTypes.taskDesignSpecPushed },
      { type: queryInvalidationEventTypes.taskHandoffStatusPushed },
      { type: queryInvalidationEventTypes.taskSelectionLinked },
      () => [
        figOpsQueryKeys.task.trackedItem(itemIdFor(event)),
        figOpsQueryKeys.task.panel(itemIdFor(event))
      ]
    )
    .exhaustive();
};

export const invalidateFigOpsQueriesForEvent = (
  queryClient: QueryInvalidationClient,
  event: Event
): void => {
  for (const queryKey of queryKeysForFigOpsEvent(event)) {
    void queryClient.invalidateQueries({ queryKey });
  }
};

const itemIdFor = (event: Event): string => {
  const itemId = (event as { readonly itemId?: unknown }).itemId;
  return typeof itemId === "string" ? itemId : "";
};

const fileKeyFor = (event: Event): string => {
  const fileKey = (event as { readonly fileKey?: unknown }).fileKey;
  return typeof fileKey === "string" ? fileKey : "";
};

const isQueryInvalidationEvent = (event: Event): event is QueryInvalidationEvent =>
  queryInvalidationEventTypeValues.includes(event.type as QueryInvalidationEventType);
