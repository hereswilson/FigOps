import type { SelectionSnapshot } from "@core/figma/SelectionSnapshot";
import type {
  SourceControlProviderKind,
  TrackerProviderKind
} from "@core/platform/TrackerProviderKind";
import type {
  BranchLink,
  DevelopmentFeed,
  SprintCoverage,
  TrackedItem
} from "./TrackedItem";
import type { INativeFieldDiscovery } from "./NativeFieldDiscovery";
import type { SourceControlConnection, TrackerConnection } from "./TrackerConnection";

export interface FetchTrackedItemRequest {
  readonly itemId: string;
  readonly connection: TrackerConnection;
}

export interface SprintCoverageRequest {
  readonly sprintName: string;
  readonly connection: TrackerConnection;
  readonly linkedItemIds: readonly string[];
}

export interface ITaskTrackerReader {
  fetchTrackedItem(request: FetchTrackedItemRequest): Promise<TrackedItem>;
  getSprintCoverage(request: SprintCoverageRequest): Promise<SprintCoverage>;
}

export interface ITaskCommentWriter {
  addComment(request: {
    readonly itemId: string;
    readonly markdownMessage: string;
    readonly connection: TrackerConnection;
  }): Promise<boolean>;
}

export interface IHandoffStatusWriter {
  pushHandoffStatus(request: {
    readonly itemId: string;
    readonly status: string;
    readonly connection: TrackerConnection;
  }): Promise<boolean>;
}

export interface IDesignSpecWriter {
  pushDesignSpec(request: {
    readonly itemId: string;
    readonly markdownSpec: string;
    readonly designTokens: Record<string, string>;
    readonly connection: TrackerConnection;
  }): Promise<boolean>;
}

export type ITaskTrackerWriter = ITaskCommentWriter & IHandoffStatusWriter & IDesignSpecWriter;

export interface ISourceControlReader {
  getDevelopmentFeed(request: {
    readonly itemId: string;
    readonly connection: SourceControlConnection;
  }): Promise<DevelopmentFeed>;

  linkBranch(request: {
    readonly itemId: string;
    readonly branchName: string;
    readonly connection: SourceControlConnection;
  }): Promise<BranchLink>;
}

export interface CanvasLinkRepository {
  linkSelection(request: {
    readonly item: TrackedItem;
    readonly snapshot: SelectionSnapshot;
  }): Promise<void>;

  getLinkedTask(request: {
    readonly selectedNodeId: string;
    readonly provider?: TrackerProviderKind;
  }): Promise<TrackedItem | null>;

  syncStatus(request: {
    readonly item: TrackedItem;
    readonly snapshot: SelectionSnapshot;
  }): Promise<void>;
}

export interface SelectionSnapshotProvider {
  getCurrentSelection(): Promise<SelectionSnapshot>;
}

export interface VersionSnapshot {
  readonly id: string;
}

export interface VersionHistoryProvider {
  saveVersionSnapshot(request: {
    readonly title: string;
    readonly description?: string;
  }): Promise<VersionSnapshot>;
}

export interface TaskProviderRegistry {
  readerFor(provider: TrackerProviderKind): ITaskTrackerReader;
  writerFor(provider: TrackerProviderKind): ITaskTrackerWriter;
  commentWriterFor(provider: TrackerProviderKind): ITaskCommentWriter;
  handoffStatusWriterFor(provider: TrackerProviderKind): IHandoffStatusWriter;
  designSpecWriterFor(provider: TrackerProviderKind): IDesignSpecWriter;
  fieldDiscoveryFor(provider: TrackerProviderKind): INativeFieldDiscovery;
  sourceControlFor(provider: SourceControlProviderKind): ISourceControlReader;
}
