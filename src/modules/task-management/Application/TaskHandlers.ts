import { extractDesignTokensFromSnapshot } from "@core/figma/DesignTokens";
import { AppError } from "@core/errors/AppError";
import type { Mediator } from "@core/messaging/Mediator";
import type { Event } from "@core/messaging/contracts";
import { GetHandoffPreparationQuery } from "@modules/code-generation/PublicAPI/messages";
import {
  FetchTrackedItemQuery,
  DiscoverNativeFieldsQuery,
  TaskBranchLinkedEvent,
  TaskCanvasStatusSyncedEvent,
  TaskCommentAddedEvent,
  TaskDesignSpecPushedEvent,
  TaskHandoffStatusPushedEvent,
  TaskMessageTypes,
  TaskOutboxUpdatedEvent,
  TaskSelectionLinkedEvent
} from "../PublicAPI/messages";
import type {
  AddCommentCommand,
  GetDevelopmentFeedQuery,
  GetLinkedTaskQuery,
  GetSprintCoverageQuery,
  GetTaskPanelReadModelQuery,
  LinkBranchCommand,
  LinkSelectionToTaskCommand,
  PushDesignSpecCommand,
  PushHandoffStatusCommand,
  SyncCanvasStatusCommand
} from "../PublicAPI/messages";
import type {
  CanvasLinkRepository,
  SelectionSnapshotProvider,
  TaskProviderRegistry,
  VersionHistoryProvider
} from "../Domain/TaskPorts";
import type {
  SourceControlConnection,
  TrackerConnectionResolver
} from "../Domain/TrackerConnection";
import { mergeDevelopmentFeed } from "../Domain/DevelopmentFeed";
import { BranchName, TrackedItemId } from "../Domain/TaskIdentifiers";
import { buildTaskPanelReadModel, emptyDevelopmentFeed } from "./TaskReadModel";
import type { QueueFailedTaskWriteRequest, TaskWriteOutbox } from "./OutboxHandlers";

type TaskEventPublisher = (event: Event) => void | Promise<void>;
const noopTaskEventPublisher: TaskEventPublisher = async () => undefined;

export class FetchTrackedItemHandler {
  constructor(
    private readonly connections: TrackerConnectionResolver,
    private readonly providers: TaskProviderRegistry
  ) {}

  async handle(query: FetchTrackedItemQuery) {
    const itemId = TrackedItemId.assert(query.itemId);
    const connection = await this.connections.resolve(query.provider);
    const [item, sourceConnection] = await Promise.all([
      this.providers.readerFor(connection.provider).fetchTrackedItem({
        itemId,
        connection
      }),
      this.connections.resolveSourceControl()
    ]);
    if (sourceConnection.provider === "none" || sourceConnection.provider === connection.provider) {
      return item;
    }

    const feed = await this.providers.sourceControlFor(sourceConnection.provider).getDevelopmentFeed({
      itemId,
      connection: sourceConnection
    });

    return mergeDevelopmentFeed(item, feed);
  }
}

export class LinkSelectionToTaskHandler {
  constructor(
    private readonly fetchTrackedItem: FetchTrackedItemHandler,
    private readonly selectionProvider: SelectionSnapshotProvider,
    private readonly canvasLinks: CanvasLinkRepository,
    private readonly publishEvent: TaskEventPublisher = noopTaskEventPublisher
  ) {}

  async handle(command: LinkSelectionToTaskCommand): Promise<void> {
    const itemId = TrackedItemId.assert(command.itemId);
    const [item, snapshot] = await Promise.all([
      this.fetchTrackedItem.handle(new FetchTrackedItemQuery(itemId, command.provider)),
      this.selectionProvider.getCurrentSelection()
    ]);
    await this.canvasLinks.linkSelection({ item, snapshot });
    void this.publishEvent(new TaskSelectionLinkedEvent(itemId, command.provider));
  }
}

export class GetLinkedTaskHandler {
  constructor(private readonly canvasLinks: CanvasLinkRepository) {}

  async handle(query: GetLinkedTaskQuery) {
    return this.canvasLinks.getLinkedTask({
      selectedNodeId: query.selectedNodeId,
      provider: query.provider
    });
  }
}

export class GetSprintCoverageHandler {
  constructor(
    private readonly connections: TrackerConnectionResolver,
    private readonly providers: TaskProviderRegistry,
    private readonly linkedItemIds: () => readonly string[]
  ) {}

  async handle(query: GetSprintCoverageQuery) {
    const connection = await this.connections.resolve(query.provider);
    return this.providers.readerFor(connection.provider).getSprintCoverage({
      sprintName: query.sprintName,
      connection,
      linkedItemIds: this.linkedItemIds()
    });
  }
}

export class AddCommentHandler {
  constructor(
    private readonly connections: TrackerConnectionResolver,
    private readonly providers: TaskProviderRegistry,
    private readonly publishEvent: TaskEventPublisher = noopTaskEventPublisher,
    private readonly outbox?: TaskWriteOutbox
  ) {}

  async handle(command: AddCommentCommand): Promise<boolean> {
    const itemId = TrackedItemId.assert(command.itemId);
    const connection = await this.connections.resolve(command.provider);
    let added: boolean;
    try {
      added = await this.providers.commentWriterFor(connection.provider).addComment({
        itemId,
        markdownMessage: command.markdownMessage,
        connection
      });
    } catch (error) {
      await queueFailedWrite(this.outbox, this.publishEvent, {
        operation: TaskMessageTypes.addComment,
        provider: connection.provider,
        itemId,
        payload: { markdownMessage: command.markdownMessage },
        error
      });
      return false;
    }

    if (!added) {
      await queueFailedWrite(this.outbox, this.publishEvent, {
        operation: TaskMessageTypes.addComment,
        provider: connection.provider,
        itemId,
        payload: { markdownMessage: command.markdownMessage },
        error: "Provider returned false."
      });
    }

    if (added) {
      void this.publishEvent(new TaskCommentAddedEvent(itemId, connection.provider));
    }

    return added;
  }
}

export class PushHandoffStatusHandler {
  constructor(
    private readonly connections: TrackerConnectionResolver,
    private readonly providers: TaskProviderRegistry,
    private readonly publishEvent: TaskEventPublisher = noopTaskEventPublisher,
    private readonly outbox?: TaskWriteOutbox
  ) {}

  async handle(command: PushHandoffStatusCommand): Promise<boolean> {
    const itemId = TrackedItemId.assert(command.itemId);
    const connection = await this.connections.resolve(command.provider);
    let pushed: boolean;
    try {
      pushed = await this.providers.handoffStatusWriterFor(connection.provider).pushHandoffStatus({
        itemId,
        status: command.status,
        connection
      });
    } catch (error) {
      await queueFailedWrite(this.outbox, this.publishEvent, {
        operation: TaskMessageTypes.pushHandoffStatus,
        provider: connection.provider,
        itemId,
        payload: { status: command.status },
        error
      });
      return false;
    }

    if (!pushed) {
      await queueFailedWrite(this.outbox, this.publishEvent, {
        operation: TaskMessageTypes.pushHandoffStatus,
        provider: connection.provider,
        itemId,
        payload: { status: command.status },
        error: "Provider returned false."
      });
    }

    if (pushed) {
      void this.publishEvent(
        new TaskHandoffStatusPushedEvent(itemId, connection.provider, command.status)
      );
    }

    return pushed;
  }
}

export class PushDesignSpecHandler {
  constructor(
    private readonly connections: TrackerConnectionResolver,
    private readonly providers: TaskProviderRegistry,
    private readonly selectionProvider?: SelectionSnapshotProvider,
    private readonly versionHistory?: VersionHistoryProvider,
    private readonly publishEvent: TaskEventPublisher = noopTaskEventPublisher,
    private readonly outbox?: TaskWriteOutbox,
    private readonly mediator?: Mediator
  ) {}

  async handle(command: PushDesignSpecCommand): Promise<boolean> {
    const itemId = TrackedItemId.assert(command.itemId);
    const prepareFromSelection = !command.markdownSpec.trim();
    const spec = prepareFromSelection
      ? await this.prepareSelectionDesignSpec()
      : { markdownSpec: command.markdownSpec, designTokens: command.designTokens ?? {} };
    const connection = await this.connections.resolve(command.provider);
    const requestedTokens = spec.designTokens;
    const designTokens =
      prepareFromSelection || Object.keys(requestedTokens).length > 0 || !this.selectionProvider
        ? requestedTokens
        : extractDesignTokensFromSnapshot(await this.selectionProvider.getCurrentSelection());
    const version = this.versionHistory
      ? await this.versionHistory.saveVersionSnapshot({
          title: `FigOps design spec for ${itemId}`,
          description: spec.markdownSpec
        })
      : undefined;
    const markdownSpec = version
      ? `${spec.markdownSpec}\n\nFigma version snapshot: ${version.id}`
      : spec.markdownSpec;

    let pushed: boolean;
    try {
      pushed = await this.providers.designSpecWriterFor(connection.provider).pushDesignSpec({
        itemId,
        markdownSpec,
        designTokens,
        connection
      });
    } catch (error) {
      await queueFailedWrite(this.outbox, this.publishEvent, {
        operation: TaskMessageTypes.pushDesignSpec,
        provider: connection.provider,
        itemId,
        payload: { markdownSpec, designTokens },
        error
      });
      return false;
    }

    if (!pushed) {
      await queueFailedWrite(this.outbox, this.publishEvent, {
        operation: TaskMessageTypes.pushDesignSpec,
        provider: connection.provider,
        itemId,
        payload: { markdownSpec, designTokens },
        error: "Provider returned false."
      });
    }

    if (pushed) {
      void this.publishEvent(new TaskDesignSpecPushedEvent(itemId, connection.provider));
    }

    return pushed;
  }

  private async prepareSelectionDesignSpec() {
    const snapshot = await this.selectionProvider?.getCurrentSelection();
    if (!snapshot?.selectedNodeIds.length || !snapshot.nodes.length) {
      throw new AppError({
        code: "task.design_spec.selection_required",
        message: "Select a frame or component before pushing a design spec.",
        severity: "warning",
        slice: "task-management",
        operation: TaskMessageTypes.pushDesignSpec
      });
    }
    if (!this.mediator) {
      throw new AppError({
        code: "task.design_spec.preparation_unavailable",
        message: "Design spec preparation is unavailable. Reopen the plugin and retry.",
        severity: "error",
        slice: "task-management",
        operation: TaskMessageTypes.pushDesignSpec
      });
    }
    const handoff = await this.mediator.send(new GetHandoffPreparationQuery(undefined, snapshot));
    if (!handoff.snippet.code.trim()) {
      throw new AppError({
        code: "task.design_spec.source_required",
        message: "Generate a handoff for the current selection before pushing a design spec.",
        severity: "warning",
        slice: "task-management",
        operation: TaskMessageTypes.pushDesignSpec
      });
    }
    return {
      markdownSpec: [
        "# Design spec",
        `## Current selection\n\n${snapshot.nodes.map((node) => `- ${node.name}`).join("\n")}`,
        handoff.livingTokenDocumentation?.markdown,
        handoff.designSystemReleaseDocumentation?.markdown,
        `## Prepared handoff\n\n~~~${handoff.snippet.language.toLowerCase()}\n${handoff.snippet.code}\n~~~`
      ].filter((section) => section !== undefined).join("\n\n"),
      designTokens: extractDesignTokensFromSnapshot(snapshot)
    };
  }
}

export class SyncCanvasStatusHandler {
  constructor(
    private readonly fetchTrackedItem: FetchTrackedItemHandler,
    private readonly selectionProvider: SelectionSnapshotProvider,
    private readonly canvasLinks: CanvasLinkRepository,
    private readonly publishEvent: TaskEventPublisher = noopTaskEventPublisher
  ) {}

  async handle(command: SyncCanvasStatusCommand): Promise<void> {
    const itemId = TrackedItemId.assert(command.itemId);
    const [item, snapshot] = await Promise.all([
      this.fetchTrackedItem.handle(new FetchTrackedItemQuery(itemId, command.provider)),
      this.selectionProvider.getCurrentSelection()
    ]);
    await this.canvasLinks.syncStatus({ item, snapshot });
    void this.publishEvent(new TaskCanvasStatusSyncedEvent(itemId, command.provider));
  }
}

export class GetTaskPanelReadModelHandler {
  constructor(
    private readonly connections: TrackerConnectionResolver,
    private readonly providers: TaskProviderRegistry
  ) {}

  async handle(query: GetTaskPanelReadModelQuery) {
    const itemId = TrackedItemId.assert(query.itemId);
    const [connection, sourceConnection] = await Promise.all([
      this.connections.resolve(query.provider),
      this.connections.resolveSourceControl(query.sourceControlProvider)
    ]);
    const item = await this.providers.readerFor(connection.provider).fetchTrackedItem({
      itemId,
      connection
    });
    const developmentFeed =
      sourceConnection.provider === "none"
        ? emptyDevelopmentFeed(itemId)
        : await this.providers.sourceControlFor(sourceConnection.provider).getDevelopmentFeed({
            itemId,
            connection: sourceConnection
          });

    return buildTaskPanelReadModel(item, developmentFeed);
  }
}

export class GetDevelopmentFeedHandler {
  constructor(
    private readonly connections: TrackerConnectionResolver,
    private readonly providers: TaskProviderRegistry
  ) {}

  async handle(query: GetDevelopmentFeedQuery) {
    const itemId = TrackedItemId.assert(query.itemId);
    const connection = await resolveSourceControlConnection(this.connections, query.provider);
    return this.providers.sourceControlFor(connection.provider).getDevelopmentFeed({
      itemId,
      connection
    });
  }
}

export class DiscoverNativeFieldsHandler {
  constructor(
    private readonly connections: TrackerConnectionResolver,
    private readonly providers: TaskProviderRegistry
  ) {}

  async handle(query: DiscoverNativeFieldsQuery) {
    const connection = await this.connections.resolve(query.provider);
    return this.providers.fieldDiscoveryFor(connection.provider).discoverNativeFields({
      connection,
      issueTypeId: query.options?.issueTypeId,
      projectKey: query.options?.projectKey,
      sampleItemId: query.options?.sampleItemId,
      workItemType: query.options?.workItemType
    });
  }
}

export class LinkBranchHandler {
  constructor(
    private readonly connections: TrackerConnectionResolver,
    private readonly providers: TaskProviderRegistry,
    private readonly publishEvent: TaskEventPublisher = noopTaskEventPublisher
  ) {}

  async handle(command: LinkBranchCommand): Promise<boolean> {
    const itemId = TrackedItemId.assert(command.itemId);
    const branchName = BranchName.assert(command.branchName);
    const connection = await resolveSourceControlConnection(this.connections, command.provider);
    await this.providers.sourceControlFor(connection.provider).linkBranch({
      itemId,
      branchName,
      connection
    });
    void this.publishEvent(
      new TaskBranchLinkedEvent(itemId, branchName, connection.provider)
    );
    return true;
  }
}

const resolveSourceControlConnection = async (
  connections: TrackerConnectionResolver,
  provider?: Parameters<TrackerConnectionResolver["resolveSourceControl"]>[0]
): Promise<SourceControlConnection> => connections.resolveSourceControl(provider);

const queueFailedWrite = async (
  outbox: TaskWriteOutbox | undefined,
  publishEvent: TaskEventPublisher,
  request: QueueFailedTaskWriteRequest
): Promise<void> => {
  if (!outbox) {
    return;
  }

  await outbox.enqueueFailedWrite(request);
  void publishEvent(new TaskOutboxUpdatedEvent());
};
