import type { CacheProvider } from "@core/cache/CacheProvider";
import { redactSensitiveText } from "@core/errors/AppError";
import type { SourceControlProviderKind, TrackerProviderKind } from "@core/platform/TrackerProviderKind";
import type {
  FetchTrackedItemRequest,
  ISourceControlReader,
  ITaskTrackerReader,
  SprintCoverageRequest
} from "../Domain/TaskPorts";
import type {
  BranchLink,
  DevelopmentFeed,
  SprintCoverage,
  TrackedItem
} from "../Domain/TrackedItem";
import { lastKnownTaskDataStorageKeys } from "./StorageBackedLastKnownTaskDataCache";

export abstract class TaskTrackerReaderDecorator implements ITaskTrackerReader {
  constructor(protected readonly inner: ITaskTrackerReader) {}

  fetchTrackedItem(request: FetchTrackedItemRequest): Promise<TrackedItem> {
    return this.inner.fetchTrackedItem(request);
  }

  getSprintCoverage(request: SprintCoverageRequest): Promise<SprintCoverage> {
    return this.inner.getSprintCoverage(request);
  }
}

export abstract class SourceControlReaderDecorator implements ISourceControlReader {
  constructor(protected readonly inner: ISourceControlReader) {}

  getDevelopmentFeed(
    request: Parameters<ISourceControlReader["getDevelopmentFeed"]>[0]
  ): Promise<DevelopmentFeed> {
    return this.inner.getDevelopmentFeed(request);
  }

  linkBranch(request: Parameters<ISourceControlReader["linkBranch"]>[0]): Promise<BranchLink> {
    return this.inner.linkBranch(request);
  }
}

export interface ReadThroughTaskTrackerReaderOptions {
  readonly trackedItemTtlSeconds: number;
  readonly sprintCoverageTtlSeconds: number;
}

export class ReadThroughTaskTrackerReaderDecorator extends TaskTrackerReaderDecorator {
  private readonly reads = new Map<string, Promise<unknown>>();

  constructor(
    inner: ITaskTrackerReader,
    private readonly cache: CacheProvider,
    private readonly options: ReadThroughTaskTrackerReaderOptions
  ) {
    super(inner);
  }

  override async fetchTrackedItem(request: FetchTrackedItemRequest): Promise<TrackedItem> {
    const key = `figops.cache.${lastKnownTaskDataStorageKeys.trackedItem(request)}`;
    return this.readThroughCache(key, this.options.trackedItemTtlSeconds, () =>
      this.inner.fetchTrackedItem(request)
    );
  }

  override async getSprintCoverage(request: SprintCoverageRequest): Promise<SprintCoverage> {
    const key = `figops.cache.${lastKnownTaskDataStorageKeys.sprintCoverage(request)}`;
    return this.readThroughCache(key, this.options.sprintCoverageTtlSeconds, () =>
      this.inner.getSprintCoverage(request)
    );
  }

  private async readThroughCache<TValue>(
    key: string,
    ttlSeconds: number,
    fetchFresh: () => Promise<TValue>
  ): Promise<TValue> {
    const cached = await this.cache.get<TValue>(key);
    if (cached !== null) {
      return cached;
    }

    const existing = this.reads.get(key) as Promise<TValue> | undefined;
    if (existing) {
      return existing;
    }

    const pending = fetchFresh()
      .then(async (fresh) => {
        await this.cache.set(key, fresh, ttlSeconds);
        return fresh;
      })
      .finally(() => this.reads.delete(key));
    this.reads.set(key, pending);
    return pending;
  }
}

export type ProviderReadDiagnosticStatus = "degraded" | "succeeded";
export type TaskTrackerReadOperation = "fetchTrackedItem" | "getSprintCoverage";

export interface ProviderReadDiagnosticEvent {
  readonly itemId?: string;
  readonly message?: string;
  readonly operation: TaskTrackerReadOperation;
  readonly provider: TrackerProviderKind;
  readonly sprintName?: string;
  readonly status: ProviderReadDiagnosticStatus;
}

export interface ProviderReadDiagnosticsSink {
  record(event: ProviderReadDiagnosticEvent): Promise<void> | void;
}

export class ProviderReadDiagnosticsTaskTrackerReader extends TaskTrackerReaderDecorator {
  constructor(
    inner: ITaskTrackerReader,
    private readonly diagnostics: ProviderReadDiagnosticsSink
  ) {
    super(inner);
  }

  override fetchTrackedItem(request: FetchTrackedItemRequest): Promise<TrackedItem> {
    return this.recordRead(
      {
        itemId: request.itemId,
        operation: "fetchTrackedItem",
        provider: request.connection.provider
      },
      () => this.inner.fetchTrackedItem(request)
    );
  }

  override getSprintCoverage(request: SprintCoverageRequest): Promise<SprintCoverage> {
    return this.recordRead(
      {
        operation: "getSprintCoverage",
        provider: request.connection.provider,
        sprintName: request.sprintName
      },
      () => this.inner.getSprintCoverage(request)
    );
  }

  private async recordRead<TValue>(
    context: Omit<ProviderReadDiagnosticEvent, "message" | "status">,
    read: () => Promise<TValue>
  ): Promise<TValue> {
    try {
      const value = await read();
      await this.record({ ...context, status: "succeeded" });
      return value;
    } catch (error: unknown) {
      await this.record({
        ...context,
        message: providerReadErrorMessage(error),
        status: "degraded"
      });
      throw error;
    }
  }

  private async record(event: ProviderReadDiagnosticEvent): Promise<void> {
    try {
      await this.diagnostics.record(event);
    } catch {
      // Diagnostics must never make provider reads look worse than they are.
    }
  }
}

export interface SourceControlReadDiagnosticEvent {
  readonly itemId: string;
  readonly message?: string;
  readonly operation: "getDevelopmentFeed";
  readonly provider: SourceControlProviderKind;
  readonly status: ProviderReadDiagnosticStatus;
}

const providerReadErrorMessage = (error: unknown): string => {
  if (error instanceof Error && error.message.trim().length > 0) {
    return redactSensitiveText(error.message);
  }

  if (typeof error === "string" && error.trim().length > 0) {
    return redactSensitiveText(error);
  }

  return "Provider read failed.";
};
