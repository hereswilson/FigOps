import type { StorageBackedCacheProvider } from "@core/cache/StorageBackedCacheProvider";
import type {
  SourceControlProviderKind,
  TrackerProviderKind
} from "@core/platform/TrackerProviderKind";
import type { LastKnownTaskDataCache } from "@modules/task-management/Domain/LastKnownTaskData";
import type { INativeFieldDiscovery } from "@modules/task-management/Domain/NativeFieldDiscovery";
import type {
  IDesignSpecWriter,
  IHandoffStatusWriter,
  ISourceControlReader,
  ITaskCommentWriter,
  ITaskTrackerReader,
  ITaskTrackerWriter
} from "@modules/task-management/Domain/TaskPorts";
import { CommentBackedDesignSpecWriter } from "@modules/task-management/Infrastructure/CommentBackedDesignSpecWriter";
import {
  StaleWhileRevalidateSourceControlReader,
  StaleWhileRevalidateTaskTrackerReader
} from "@modules/task-management/Infrastructure/StaleWhileRevalidateTaskDataReaders";

export type TaskProviderBundle = {
  readonly fieldDiscovery?: INativeFieldDiscovery;
  readonly reader: ITaskTrackerReader;
  readonly sourceControl: ISourceControlReader;
} & (
  | {
      readonly writer: ITaskTrackerWriter;
      readonly commentWriter?: never;
      readonly handoffStatusWriter?: never;
      readonly designSpecWriter?: never;
    }
  | {
      readonly writer?: ITaskTrackerWriter;
      readonly commentWriter: ITaskCommentWriter;
      readonly handoffStatusWriter: IHandoffStatusWriter;
      readonly designSpecWriter: IDesignSpecWriter;
    }
);

export type TaskProviderBundleMap = Partial<
  Record<TrackerProviderKind | SourceControlProviderKind, TaskProviderBundle>
>;

export interface TaskProviderBundleContext {
  readonly cache: StorageBackedCacheProvider;
  readonly lastKnownTaskData: LastKnownTaskDataCache;
  readonly liveWrites: boolean;
  readonly mockWriter: ITaskTrackerWriter;
  readonly unsupportedSourceControl: ISourceControlReader;
  readonly unsupportedTaskTracker: ITaskTrackerReader &
    ITaskTrackerWriter &
    IHandoffStatusWriter &
    IDesignSpecWriter;
}

export const cached = (
  reader: ITaskTrackerReader,
  context: TaskProviderBundleContext
): StaleWhileRevalidateTaskTrackerReader =>
  new StaleWhileRevalidateTaskTrackerReader(reader, context.lastKnownTaskData, {
    trackedItemTtlMs: 300_000
  });

export const cachedSourceControl = (
  sourceControl: ISourceControlReader,
  context: TaskProviderBundleContext
): StaleWhileRevalidateSourceControlReader =>
  new StaleWhileRevalidateSourceControlReader(sourceControl, context.lastKnownTaskData, {
    developmentFeedTtlMs: 120_000
  });

export const commentOnlyProvider = (
  context: TaskProviderBundleContext,
  reader: ITaskTrackerReader,
  commentWriter: ITaskCommentWriter,
  sourceControl: ISourceControlReader = context.unsupportedSourceControl,
  handoffStatusWriter: IHandoffStatusWriter = context.unsupportedTaskTracker
): TaskProviderBundle =>
  context.liveWrites
    ? {
        reader,
        commentWriter,
        handoffStatusWriter,
        designSpecWriter: new CommentBackedDesignSpecWriter(commentWriter),
        sourceControl
      }
    : {
        reader,
        writer: context.mockWriter,
        sourceControl
      };

export const readerOnlyProvider = (
  context: TaskProviderBundleContext,
  reader: ITaskTrackerReader,
  sourceControl: ISourceControlReader = context.unsupportedSourceControl
): TaskProviderBundle => ({
  reader,
  writer: context.liveWrites ? context.unsupportedTaskTracker : context.mockWriter,
  sourceControl
});
