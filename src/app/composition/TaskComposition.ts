import type { Mediator } from "@core/messaging/Mediator";
import { createTraceId } from "@core/ids/TraceIds";
import type { IStorageProvider } from "@core/storage/IStorageProvider";
import { InMemoryCodegenSelectionProvider } from "@modules/code-generation/Infrastructure/InMemoryCodegenSelectionProvider";
import {
  AddCommentHandler,
  DiscoverNativeFieldsHandler,
  FetchTrackedItemHandler,
  GetDevelopmentFeedHandler,
  GetLinkedTaskHandler,
  GetSprintCoverageHandler,
  GetTaskPanelReadModelHandler,
  LinkBranchHandler,
  LinkSelectionToTaskHandler,
  PushDesignSpecHandler,
  PushHandoffStatusHandler,
  SyncCanvasStatusHandler
} from "@modules/task-management/Application/TaskHandlers";
import {
  DiscardOutboxEntryHandler,
  GetOutboxReadModelHandler,
  ReplayOutboxEntryHandler,
  TaskWriteOutbox,
  toQueuedWriteReadModel
} from "@modules/task-management/Application/OutboxHandlers";
import {
  GetLocalAuditTimelineHandler,
  RecordLocalAuditEventHandler
} from "@modules/task-management/Application/LocalAuditTimelineHandlers";
import {
  AddCommentCommand,
  DiscardQueuedWriteCommand,
  DiscoverNativeFieldsQuery,
  FetchTrackedItemQuery,
  GetDevelopmentFeedQuery,
  GetLinkedTaskQuery,
  GetLocalAuditTimelineQuery,
  GetOutboxReadModelQuery,
  GetSprintCoverageQuery,
  GetTaskPanelReadModelQuery,
  LinkBranchCommand,
  LinkSelectionToTaskCommand,
  PushDesignSpecCommand,
  PushHandoffStatusCommand,
  RecordLocalAuditEventCommand,
  ReplayQueuedWriteCommand,
  SyncCanvasStatusCommand,
  TaskMessageTypes,
  TaskOutboxUpdatedEvent
} from "@modules/task-management/PublicAPI";
import type { OutboxEntry } from "@modules/task-management/Domain/OutboxEntry";
import type {
  CanvasLinkRepository,
  SelectionSnapshotProvider,
  TaskProviderRegistry,
  VersionHistoryProvider
} from "@modules/task-management/Domain/TaskPorts";
import type { TrackerConnectionResolver } from "@modules/task-management/Domain/TrackerConnection";
import { ClientStorageLocalAuditTimelineRepository } from "@modules/task-management/Infrastructure/ClientStorageLocalAuditTimelineRepository";
import { ClientStorageOutboxRepository } from "@modules/task-management/Infrastructure/ClientStorageOutboxRepository";
import {
  FigmaCanvasLinkRepository,
  FigmaSelectionSnapshotProvider
} from "@modules/task-management/Infrastructure/FigmaCanvasAdapters";
import { FigmaVersionHistoryProvider } from "@modules/task-management/Infrastructure/FigmaVersionHistoryProvider";
import { InMemoryCanvasLinkRepository } from "@modules/task-management/Infrastructure/InMemoryCanvasLinkRepository";
import { SettingsBackedTrackerConnectionResolver } from "@modules/task-management/Infrastructure/SettingsBackedTrackerConnectionResolver";
import { createSandboxTaskProviderRegistry } from "../SandboxTaskProviderRegistrySetup";
import type { AppEventPublisher, MediatorRegistration } from "./MediatorRegistration";

export interface TaskCompositionOptions {
  readonly liveWrites?: boolean;
  readonly mediator: Mediator;
  readonly publishEvent: AppEventPublisher;
  readonly providerRegistryFactory?: TaskProviderRegistryFactory;
  readonly registration: MediatorRegistration;
  readonly runtime: "figma" | "memory";
  readonly storage: IStorageProvider;
}

export interface TaskCompositionServices {
  readonly addMismatchComment: (itemId: string, message: string) => Promise<boolean>;
}

export type TaskProviderRegistryFactory = (options: {
  readonly liveWrites?: boolean;
  readonly storage: IStorageProvider;
}) => TaskProviderRegistry;

export const registerTaskComposition = (options: TaskCompositionOptions): TaskCompositionServices => {
  const context = createTaskCompositionContext(options);

  registerTaskReadRequests(context);
  registerLocalSyncRequests(context);
  registerCanvasHandoffRequests(context);
  registerTaskWriteRequests(context);
  registerCanvasStatusRequest(context);
  registerSourceControlRequests(context);

  return createTaskCompositionServices(context);
};

type TaskCompositionAuditEvent = Parameters<RecordLocalAuditEventHandler["handle"]>[0];

interface TaskCompositionContext {
  readonly mediator: Mediator;
  readonly audit: (event: TaskCompositionAuditEvent) => Promise<void>;
  readonly auditTimelineRepository: ClientStorageLocalAuditTimelineRepository;
  readonly canvasLinks: CanvasLinkRepository;
  readonly connectionResolver: TrackerConnectionResolver;
  readonly currentFileKey: string;
  readonly fetchTrackedItem: FetchTrackedItemHandler;
  readonly getTaskPanelReadModel: GetTaskPanelReadModelHandler;
  readonly outboxRepository: ClientStorageOutboxRepository;
  readonly providerRegistry: TaskProviderRegistry;
  readonly publishEvent: AppEventPublisher;
  readonly recordAuditEvent: RecordLocalAuditEventHandler;
  readonly registration: MediatorRegistration;
  readonly selectionProvider: SelectionSnapshotProvider;
  readonly taskWriteOutbox: TaskWriteOutbox;
  readonly versionHistory?: VersionHistoryProvider;
}

const createTaskCompositionContext = ({
  liveWrites,
  mediator,
  publishEvent,
  providerRegistryFactory,
  registration,
  runtime,
  storage
}: TaskCompositionOptions): TaskCompositionContext => {
  const connectionResolver = new SettingsBackedTrackerConnectionResolver(mediator);
  const providerRegistry = (providerRegistryFactory ?? createSandboxTaskProviderRegistry)({
    liveWrites,
    storage
  });
  const selectionProvider =
    runtime === "figma" ? new FigmaSelectionSnapshotProvider() : new InMemoryCodegenSelectionProvider();
  const canvasLinks =
    runtime === "figma" ? new FigmaCanvasLinkRepository() : new InMemoryCanvasLinkRepository();
  const outboxRepository = new ClientStorageOutboxRepository(storage);
  const auditTimelineRepository = new ClientStorageLocalAuditTimelineRepository(storage);
  const currentFileKey = resolveCompositionFileKey(runtime);
  const recordAuditEvent = new RecordLocalAuditEventHandler(
    auditTimelineRepository,
    publishEvent,
    () => new Date(),
    currentFileKey
  );

  return {
    mediator,
    audit: (event) => recordAuditSafely(recordAuditEvent, event),
    auditTimelineRepository,
    canvasLinks,
    connectionResolver,
    currentFileKey,
    fetchTrackedItem: new FetchTrackedItemHandler(connectionResolver, providerRegistry),
    getTaskPanelReadModel: new GetTaskPanelReadModelHandler(connectionResolver, providerRegistry),
    outboxRepository,
    providerRegistry,
    publishEvent,
    recordAuditEvent,
    registration,
    selectionProvider,
    taskWriteOutbox: new TaskWriteOutbox(outboxRepository),
    ...(runtime === "figma" ? { versionHistory: new FigmaVersionHistoryProvider() } : {})
  };
};

const registerTaskReadRequests = ({
  fetchTrackedItem,
  getTaskPanelReadModel,
  registration
}: TaskCompositionContext): void => {
  registration.registerRequest(TaskMessageTypes.fetchTrackedItem, (query: FetchTrackedItemQuery) =>
    fetchTrackedItem.handle(query)
  );
  registration.registerRequest(TaskMessageTypes.getTaskPanelReadModel, (query: GetTaskPanelReadModelQuery) =>
    getTaskPanelReadModel.handle(query)
  );
};

const registerLocalSyncRequests = ({
  audit,
  auditTimelineRepository,
  connectionResolver,
  currentFileKey,
  outboxRepository,
  providerRegistry,
  publishEvent,
  recordAuditEvent,
  registration
}: TaskCompositionContext): void => {
  registration.registerRequest(TaskMessageTypes.getOutboxReadModel, (_query: GetOutboxReadModelQuery) =>
    new GetOutboxReadModelHandler(outboxRepository).handle()
  );
  registration.registerRequest(TaskMessageTypes.getLocalAuditTimeline, (query: GetLocalAuditTimelineQuery) =>
    new GetLocalAuditTimelineHandler(auditTimelineRepository, currentFileKey).handle({
      fileKey: query.fileKey,
      ...query.filters
    })
  );
  registration.registerRequest(TaskMessageTypes.recordLocalAuditEvent, (command: RecordLocalAuditEventCommand) =>
    recordAuditEvent.handle(command.event)
  );
  registration.registerRequest(TaskMessageTypes.replayQueuedWrite, async (command: ReplayQueuedWriteCommand) => {
    const entry = await new ReplayOutboxEntryHandler(
      outboxRepository,
      connectionResolver,
      providerRegistry,
      publishEvent
    ).handle(command);
    await auditOutboxEntry(audit, entry, "retry", entry.status === "succeeded"
      ? "Pending Sync item synced."
      : "Pending Sync item replay attempted.");
    void publishEvent(new TaskOutboxUpdatedEvent());
    return toQueuedWriteReadModel(entry);
  });
  registration.registerRequest(TaskMessageTypes.discardQueuedWrite, async (command: DiscardQueuedWriteCommand) => {
    const entry = await new DiscardOutboxEntryHandler(outboxRepository).handle({
      entryId: command.entryId,
      reason: command.reason
    });
    await auditOutboxEntry(audit, entry, "discard", "Pending Sync item discarded.");
    void publishEvent(new TaskOutboxUpdatedEvent());
    return toQueuedWriteReadModel(entry);
  });
};

const registerCanvasHandoffRequests = ({
  audit,
  canvasLinks,
  connectionResolver,
  fetchTrackedItem,
  providerRegistry,
  publishEvent,
  registration,
  selectionProvider
}: TaskCompositionContext): void => {
  registration.registerRequest(TaskMessageTypes.linkSelectionToTask, async (command: LinkSelectionToTaskCommand) => {
    await new LinkSelectionToTaskHandler(
      fetchTrackedItem,
      selectionProvider,
      canvasLinks,
      publishEvent
    ).handle(command);
    await auditTaskAction(audit, command.itemId, "link", "link", "Selection linked to tracked item.", {
      provider: command.provider ?? "active"
    });
  });
  registration.registerRequest(TaskMessageTypes.getLinkedTask, (query: GetLinkedTaskQuery) =>
    new GetLinkedTaskHandler(canvasLinks).handle(query)
  );
  registration.registerRequest(TaskMessageTypes.getSprintCoverage, (query: GetSprintCoverageQuery) =>
    new GetSprintCoverageHandler(
      connectionResolver,
      providerRegistry,
      () => (canvasLinks instanceof InMemoryCanvasLinkRepository ? canvasLinks.linkedItemIds() : [])
    ).handle(query)
  );
};

const registerCanvasStatusRequest = ({
  audit,
  canvasLinks,
  fetchTrackedItem,
  publishEvent,
  registration,
  selectionProvider
}: TaskCompositionContext): void => {
  registration.registerRequest(TaskMessageTypes.syncCanvasStatus, async (command: SyncCanvasStatusCommand) => {
    await new SyncCanvasStatusHandler(
      fetchTrackedItem,
      selectionProvider,
      canvasLinks,
      publishEvent
    ).handle(command);
    await auditTaskAction(audit, command.itemId, "status", "canvas-status", "Canvas status synced.", {
      provider: command.provider ?? "active"
    });
  });
};

const registerTaskWriteRequests = ({
  audit,
  mediator,
  connectionResolver,
  providerRegistry,
  publishEvent,
  registration,
  selectionProvider,
  taskWriteOutbox,
  versionHistory
}: TaskCompositionContext): void => {
  registration.registerRequest(TaskMessageTypes.addComment, async (command: AddCommentCommand) => {
    const result = await new AddCommentHandler(
      connectionResolver,
      providerRegistry,
      publishEvent,
      taskWriteOutbox
    ).handle(command);
    await auditWriteResult(
      audit,
      command.itemId,
      "comment",
      result,
      "Comment recorded.",
      "Comment queued locally.",
      command.provider
    );
    return result;
  });
  registration.registerRequest(TaskMessageTypes.pushHandoffStatus, async (command: PushHandoffStatusCommand) => {
    const result = await new PushHandoffStatusHandler(
      connectionResolver,
      providerRegistry,
      publishEvent,
      taskWriteOutbox
    ).handle(command);
    await auditWriteResult(
      audit,
      command.itemId,
      "status",
      result,
      "Handoff status pushed.",
      "Handoff status queued locally.",
      command.provider,
      { status: command.status }
    );
    return result;
  });
  registration.registerRequest(TaskMessageTypes.pushDesignSpec, async (command: PushDesignSpecCommand) => {
    const result = await new PushDesignSpecHandler(
      connectionResolver,
      providerRegistry,
      selectionProvider,
      versionHistory,
      publishEvent,
      taskWriteOutbox,
      mediator
    ).handle(command);
    await auditWriteResult(
      audit,
      command.itemId,
      "spec",
      result,
      "Design spec recorded.",
      "Design spec queued locally.",
      command.provider,
      { tokenCount: Object.keys(command.designTokens ?? {}).length }
    );
    return result;
  });
};

const registerSourceControlRequests = ({
  audit,
  connectionResolver,
  providerRegistry,
  publishEvent,
  registration
}: TaskCompositionContext): void => {
  registration.registerRequest(TaskMessageTypes.getDevelopmentFeed, (query: GetDevelopmentFeedQuery) =>
    new GetDevelopmentFeedHandler(connectionResolver, providerRegistry).handle(query)
  );
  registration.registerRequest(TaskMessageTypes.discoverNativeFields, (query: DiscoverNativeFieldsQuery) =>
    new DiscoverNativeFieldsHandler(connectionResolver, providerRegistry).handle(query)
  );
  registration.registerRequest(TaskMessageTypes.linkBranch, async (command: LinkBranchCommand) => {
    const result = await new LinkBranchHandler(connectionResolver, providerRegistry, publishEvent).handle(command);
    await auditTaskAction(audit, command.itemId, "status", "branch", "Branch linked.", {
      provider: command.provider ?? "active",
      branchName: command.branchName
    });
    return result;
  });
};

const createTaskCompositionServices = ({
  audit,
  connectionResolver,
  providerRegistry,
  publishEvent,
  taskWriteOutbox
}: TaskCompositionContext): TaskCompositionServices => ({
  addMismatchComment: async (itemId, message) => {
    const result = await new AddCommentHandler(
      connectionResolver,
      providerRegistry,
      publishEvent,
      taskWriteOutbox
    ).handle(new AddCommentCommand(itemId, message));
    await auditTaskAction(
      audit,
      itemId,
      "qa",
      "qa",
      result ? "Visual QA mismatch logged." : "Visual QA mismatch queued locally.",
      { queued: !result }
    );
    return result;
  }
});

const auditOutboxEntry = (
  audit: TaskCompositionContext["audit"],
  entry: OutboxEntry,
  kind: TaskCompositionAuditEvent["kind"],
  summary: string
): Promise<void> =>
  audit({
    kind,
    itemId: itemIdFromOutboxEntry(entry),
    correlationId: entry.correlationId,
    summary,
    metadata: outboxEntryAuditMetadata(entry)
  });

const auditTaskAction = (
  audit: TaskCompositionContext["audit"],
  itemId: string,
  kind: TaskCompositionAuditEvent["kind"],
  operation: string,
  summary: string,
  metadata: Record<string, unknown>
): Promise<void> =>
  audit({
    kind,
    itemId,
    correlationId: createActionCorrelationId(operation, itemId),
    summary,
    metadata
  });

const auditWriteResult = (
  audit: TaskCompositionContext["audit"],
  itemId: string,
  kind: TaskCompositionAuditEvent["kind"],
  succeeded: boolean,
  successSummary: string,
  queuedSummary: string,
  provider: unknown,
  metadata: Record<string, unknown> = {}
): Promise<void> =>
  audit({
    kind,
    itemId,
    correlationId: createActionCorrelationId(kind, itemId),
    summary: succeeded ? successSummary : queuedSummary,
    metadata: { provider: provider ?? "active", queued: !succeeded, ...metadata }
  });

const recordAuditSafely = async (
  handler: RecordLocalAuditEventHandler,
  event: TaskCompositionAuditEvent
): Promise<void> => {
  try {
    await handler.handle(event);
  } catch {
    // Audit is local product telemetry; it should not block the user action it describes.
  }
};

const resolveCompositionFileKey = (runtime: "figma" | "memory"): string => {
  if (runtime !== "figma" || typeof figma === "undefined") {
    return "current-file";
  }

  return figma.fileKey ?? "current-file";
};

const createActionCorrelationId = (_operation: string, _itemId: string): string =>
  createTraceId("taskaction");

const itemIdFromOutboxEntry = (entry: OutboxEntry): string | undefined => {
  const itemId = entry.payload.itemId;
  return typeof itemId === "string" && itemId.trim().length > 0 ? itemId : undefined;
};

const outboxEntryAuditMetadata = (entry: OutboxEntry): Record<string, unknown> => ({
  entryId: entry.id,
  operation: entry.operation,
  status: entry.status,
  attemptCount: entry.attemptCount,
  maxAttempts: entry.maxAttempts,
  payloadSummary: entry.payloadSummary
});
