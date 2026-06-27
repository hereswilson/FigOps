import type { Command, Event, Query } from "@core/messaging/contracts";
import type {
  SourceControlProviderKind,
  TrackerProviderKind
} from "@core/platform/TrackerProviderKind";
import type { ReadonlyDeep, Simplify } from "type-fest";
import type {
  TaskAuditEventKindDto,
  TaskDevelopmentFeedDto,
  TaskItemDto,
  TaskLocalAuditTimelineDto,
  TaskLocalAuditTimelineEntryDto,
  TaskNativeFieldDiscoveryDto,
  TaskOutboxReadModelDto,
  TaskPanelReadModelDto,
  TaskQueuedWriteReadModelDto,
  TaskRecordLocalAuditEventDto,
  TaskSprintCoverageDto
} from "./contracts";

export const TaskMessageTypes = {
  fetchTrackedItem: "task.fetchTrackedItem",
  getTaskPanelReadModel: "task.getTaskPanelReadModel",
  getLinkedTask: "task.getLinkedTask",
  linkSelectionToTask: "task.linkSelectionToTask",
  getSprintCoverage: "task.getSprintCoverage",
  addComment: "task.addComment",
  pushHandoffStatus: "task.pushHandoffStatus",
  pushDesignSpec: "task.pushDesignSpec",
  syncCanvasStatus: "task.syncCanvasStatus",
  getDevelopmentFeed: "task.getDevelopmentFeed",
  discoverNativeFields: "task.discoverNativeFields",
  linkBranch: "task.linkBranch",
  getOutboxReadModel: "task.getOutboxReadModel",
  getLocalAuditTimeline: "task.getLocalAuditTimeline",
  recordLocalAuditEvent: "task.recordLocalAuditEvent",
  replayQueuedWrite: "task.replayQueuedWrite",
  discardQueuedWrite: "task.discardQueuedWrite",
  auditTimelineUpdated: "task.auditTimelineUpdated",
  branchLinked: "task.branchLinked",
  canvasStatusSynced: "task.canvasStatusSynced",
  commentAdded: "task.commentAdded",
  designSpecPushed: "task.designSpecPushed",
  handoffStatusPushed: "task.handoffStatusPushed",
  outboxUpdated: "task.outboxUpdated",
  selectionLinked: "task.selectionLinked"
} as const;

export type NativeFieldDiscoveryOptions = Simplify<
  ReadonlyDeep<{
    readonly issueTypeId?: string;
    readonly projectKey?: string;
    readonly sampleItemId?: string;
    readonly workItemType?: string;
  }>
>;

export type LocalAuditTimelineFilters = Simplify<
  ReadonlyDeep<{
    readonly kind?: TaskAuditEventKindDto;
    readonly itemId?: string;
    readonly nodeId?: string;
    readonly correlationId?: string;
  }>
>;

export class FetchTrackedItemQuery implements Query<TaskItemDto> {
  readonly type = TaskMessageTypes.fetchTrackedItem;
  readonly __response?: TaskItemDto;

  constructor(
    readonly itemId: string,
    readonly provider?: TrackerProviderKind
  ) {}
}

export class GetTaskPanelReadModelQuery implements Query<TaskPanelReadModelDto> {
  readonly type = TaskMessageTypes.getTaskPanelReadModel;
  readonly __response?: TaskPanelReadModelDto;

  constructor(
    readonly itemId: string,
    readonly provider?: TrackerProviderKind,
    readonly sourceControlProvider?: SourceControlProviderKind
  ) {}
}

export class GetLinkedTaskQuery implements Query<TaskItemDto | null> {
  readonly type = TaskMessageTypes.getLinkedTask;
  readonly __response?: TaskItemDto | null;

  constructor(
    readonly selectedNodeId: string,
    readonly provider?: TrackerProviderKind
  ) {}
}

export class LinkSelectionToTaskCommand implements Command<void> {
  readonly type = TaskMessageTypes.linkSelectionToTask;
  readonly __response?: void;

  constructor(readonly itemId: string, readonly provider?: TrackerProviderKind) {}
}

export class GetSprintCoverageQuery implements Query<TaskSprintCoverageDto> {
  readonly type = TaskMessageTypes.getSprintCoverage;
  readonly __response?: TaskSprintCoverageDto;

  constructor(readonly sprintName: string, readonly provider?: TrackerProviderKind) {}
}

export class AddCommentCommand implements Command<boolean> {
  readonly type = TaskMessageTypes.addComment;
  readonly __response?: boolean;

  constructor(
    readonly itemId: string,
    readonly markdownMessage: string,
    readonly provider?: TrackerProviderKind
  ) {}
}

export class PushHandoffStatusCommand implements Command<boolean> {
  readonly type = TaskMessageTypes.pushHandoffStatus;
  readonly __response?: boolean;

  constructor(
    readonly itemId: string,
    readonly status: string,
    readonly provider?: TrackerProviderKind
  ) {}
}

export class PushDesignSpecCommand implements Command<boolean> {
  readonly type = TaskMessageTypes.pushDesignSpec;
  readonly __response?: boolean;

  constructor(
    readonly itemId: string,
    readonly markdownSpec: string,
    readonly designTokens: Record<string, string> = {},
    readonly provider?: TrackerProviderKind
  ) {}
}

export class SyncCanvasStatusCommand implements Command<void> {
  readonly type = TaskMessageTypes.syncCanvasStatus;
  readonly __response?: void;

  constructor(readonly itemId: string, readonly provider?: TrackerProviderKind) {}
}

export class GetDevelopmentFeedQuery implements Query<TaskDevelopmentFeedDto> {
  readonly type = TaskMessageTypes.getDevelopmentFeed;
  readonly __response?: TaskDevelopmentFeedDto;

  constructor(readonly itemId: string, readonly provider?: SourceControlProviderKind) {}
}

export class DiscoverNativeFieldsQuery implements Query<TaskNativeFieldDiscoveryDto> {
  readonly type = TaskMessageTypes.discoverNativeFields;
  readonly __response?: TaskNativeFieldDiscoveryDto;

  constructor(
    readonly provider?: TrackerProviderKind,
    readonly options: NativeFieldDiscoveryOptions = {}
  ) {}
}

export class LinkBranchCommand implements Command<boolean> {
  readonly type = TaskMessageTypes.linkBranch;
  readonly __response?: boolean;

  constructor(
    readonly itemId: string,
    readonly branchName: string,
    readonly provider?: SourceControlProviderKind
  ) {}
}

export class GetOutboxReadModelQuery implements Query<TaskOutboxReadModelDto> {
  readonly type = TaskMessageTypes.getOutboxReadModel;
  readonly __response?: TaskOutboxReadModelDto;
}

export class GetLocalAuditTimelineQuery implements Query<TaskLocalAuditTimelineDto> {
  readonly type = TaskMessageTypes.getLocalAuditTimeline;
  readonly __response?: TaskLocalAuditTimelineDto;

  constructor(
    readonly fileKey?: string,
    readonly filters: LocalAuditTimelineFilters = {}
  ) {}
}

export class RecordLocalAuditEventCommand implements Command<TaskLocalAuditTimelineEntryDto> {
  readonly type = TaskMessageTypes.recordLocalAuditEvent;
  readonly __response?: TaskLocalAuditTimelineEntryDto;

  constructor(readonly event: TaskRecordLocalAuditEventDto) {}
}

export class ReplayQueuedWriteCommand implements Command<TaskQueuedWriteReadModelDto> {
  readonly type = TaskMessageTypes.replayQueuedWrite;
  readonly __response?: TaskQueuedWriteReadModelDto;

  constructor(readonly entryId: string) {}
}

export class DiscardQueuedWriteCommand implements Command<TaskQueuedWriteReadModelDto> {
  readonly type = TaskMessageTypes.discardQueuedWrite;
  readonly __response?: TaskQueuedWriteReadModelDto;

  constructor(
    readonly entryId: string,
    readonly reason = "Discarded by user."
  ) {}
}

export class TaskCommentAddedEvent implements Event {
  readonly type = TaskMessageTypes.commentAdded;

  constructor(
    readonly itemId: string,
    readonly provider: TrackerProviderKind
  ) {}
}

export class TaskHandoffStatusPushedEvent implements Event {
  readonly type = TaskMessageTypes.handoffStatusPushed;

  constructor(
    readonly itemId: string,
    readonly provider: TrackerProviderKind,
    readonly status: string
  ) {}
}

export class TaskDesignSpecPushedEvent implements Event {
  readonly type = TaskMessageTypes.designSpecPushed;

  constructor(
    readonly itemId: string,
    readonly provider: TrackerProviderKind
  ) {}
}

export class TaskSelectionLinkedEvent implements Event {
  readonly type = TaskMessageTypes.selectionLinked;

  constructor(
    readonly itemId: string,
    readonly provider?: TrackerProviderKind
  ) {}
}

export class TaskCanvasStatusSyncedEvent implements Event {
  readonly type = TaskMessageTypes.canvasStatusSynced;

  constructor(
    readonly itemId: string,
    readonly provider?: TrackerProviderKind
  ) {}
}

export class TaskOutboxUpdatedEvent implements Event {
  readonly type = TaskMessageTypes.outboxUpdated;
}

export class TaskAuditTimelineUpdatedEvent implements Event {
  readonly type = TaskMessageTypes.auditTimelineUpdated;

  constructor(readonly fileKey: string) {}
}

export class TaskBranchLinkedEvent implements Event {
  readonly type = TaskMessageTypes.branchLinked;

  constructor(
    readonly itemId: string,
    readonly branchName: string,
    readonly provider?: SourceControlProviderKind
  ) {}
}
