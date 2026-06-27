import { redactSensitiveText } from "@core/errors/AppError";
import type {
  FetchTrackedItemRequest,
  ISourceControlReader,
  ITaskTrackerReader,
  SprintCoverageRequest
} from "../Domain/TaskPorts";
import type { LastKnownCacheMetadata, LastKnownTaskDataCache } from "../Domain/LastKnownTaskData";
import type {
  BranchLink,
  DevelopmentFeed,
  ProviderDataFreshness,
  SprintCoverage,
  TrackedItem
} from "../Domain/TrackedItem";
import { lastKnownTaskDataStorageKeys } from "./StorageBackedLastKnownTaskDataCache";

export interface StaleWhileRevalidateTaskReaderOptions {
  readonly trackedItemTtlMs: number;
  readonly sprintCoverageTtlMs?: number;
  readonly refreshFailureBackoffMs?: number;
  readonly now?: () => number;
}

export interface StaleWhileRevalidateSourceControlOptions {
  readonly developmentFeedTtlMs: number;
  readonly refreshFailureBackoffMs?: number;
  readonly now?: () => number;
}

interface RefreshFailure {
  readonly failedAtMs: number;
  readonly message: string;
}

const defaultRefreshFailureBackoffMs = 30_000;

export class StaleWhileRevalidateTaskTrackerReader implements ITaskTrackerReader {
  private readonly refreshFailures = new Map<string, RefreshFailure>();
  private readonly now: () => number;
  private readonly refreshFailureBackoffMs: number;
  private readonly sprintCoverageColdReads = new Map<string, Promise<SprintCoverage>>();
  private readonly sprintCoverageRefreshes = new Map<string, Promise<void>>();
  private readonly trackedItemColdReads = new Map<string, Promise<TrackedItem>>();
  private readonly trackedItemRefreshes = new Map<string, Promise<void>>();

  constructor(
    private readonly upstream: ITaskTrackerReader,
    private readonly cache: LastKnownTaskDataCache,
    private readonly options: StaleWhileRevalidateTaskReaderOptions
  ) {
    this.now = options.now ?? (() => Date.now());
    this.refreshFailureBackoffMs = normalizeBackoffMs(options.refreshFailureBackoffMs);
  }

  async fetchTrackedItem(request: FetchTrackedItemRequest): Promise<TrackedItem> {
    const cached = await this.cache.getTrackedItem(request);
    if (cached && !cached.metadata.isStale) {
      return cached.value;
    }

    if (cached) {
      const key = lastKnownTaskDataStorageKeys.trackedItem(request);
      this.refreshOnce(
        this.trackedItemRefreshes,
        key,
        async () => {
          const fresh = await this.upstream.fetchTrackedItem(request);
          await this.cache.setTrackedItem(request, fresh, {
            ttlMs: this.options.trackedItemTtlMs
          });
        }
      );
      return markStaleRefreshing(
        cached.value,
        cached.metadata,
        "Showing last-known task data while refreshing provider data.",
        this.refreshFailures.get(key)
      );
    }

    const key = lastKnownTaskDataStorageKeys.trackedItem(request);
    return this.readOnce(this.trackedItemColdReads, key, async () => {
      const fresh = await this.upstream.fetchTrackedItem(request);
      await this.cache.setTrackedItem(request, fresh, {
        ttlMs: this.options.trackedItemTtlMs
      });
      return markFresh(fresh);
    });
  }

  async getSprintCoverage(request: SprintCoverageRequest): Promise<SprintCoverage> {
    const cached = await this.cache.getSprintCoverage(request);
    if (cached && !cached.metadata.isStale) {
      return cached.value;
    }

    if (cached) {
      const key = lastKnownTaskDataStorageKeys.sprintCoverage(request);
      this.refreshOnce(
        this.sprintCoverageRefreshes,
        key,
        async () => {
          const fresh = await this.upstream.getSprintCoverage(request);
          await this.cache.setSprintCoverage(request, fresh, {
            ttlMs: this.options.sprintCoverageTtlMs ?? this.options.trackedItemTtlMs
          });
        }
      );
      return markStaleRefreshing(
        cached.value,
        cached.metadata,
        "Showing last-known sprint coverage while refreshing provider data.",
        this.refreshFailures.get(key)
      );
    }

    const key = lastKnownTaskDataStorageKeys.sprintCoverage(request);
    return this.readOnce(this.sprintCoverageColdReads, key, async () => {
      const fresh = await this.upstream.getSprintCoverage(request);
      await this.cache.setSprintCoverage(request, fresh, {
        ttlMs: this.options.sprintCoverageTtlMs ?? this.options.trackedItemTtlMs
      });
      return markFresh(fresh);
    });
  }

  private readOnce<TValue>(
    reads: Map<string, Promise<TValue>>,
    key: string,
    read: () => Promise<TValue>
  ): Promise<TValue> {
    const existing = reads.get(key);
    if (existing) {
      return existing;
    }

    const pending = read().finally(() => reads.delete(key));
    reads.set(key, pending);
    return pending;
  }

  private refreshOnce(
    refreshes: Map<string, Promise<void>>,
    key: string,
    refresh: () => Promise<void>
  ): void {
    if (this.shouldBackOffRefresh(key)) {
      return;
    }

    if (refreshes.has(key)) {
      return;
    }

    const refreshPromise = refresh()
      .then(() => {
        this.refreshFailures.delete(key);
      })
      .catch((error: unknown) => {
        this.refreshFailures.set(key, {
          failedAtMs: this.now(),
          message: refreshFailureMessage(error)
        });
      })
      .finally(() => refreshes.delete(key));
    refreshes.set(key, refreshPromise);
  }

  private shouldBackOffRefresh(key: string): boolean {
    const failure = this.refreshFailures.get(key);
    return (
      failure !== undefined &&
      this.refreshFailureBackoffMs > 0 &&
      this.now() - failure.failedAtMs < this.refreshFailureBackoffMs
    );
  }
}

export class StaleWhileRevalidateSourceControlReader implements ISourceControlReader {
  private readonly developmentFeedColdReads = new Map<string, Promise<DevelopmentFeed>>();
  private readonly developmentFeedRefreshes = new Map<string, Promise<void>>();
  private readonly refreshFailures = new Map<string, RefreshFailure>();
  private readonly now: () => number;
  private readonly refreshFailureBackoffMs: number;

  constructor(
    private readonly upstream: ISourceControlReader,
    private readonly cache: LastKnownTaskDataCache,
    private readonly options: StaleWhileRevalidateSourceControlOptions
  ) {
    this.now = options.now ?? (() => Date.now());
    this.refreshFailureBackoffMs = normalizeBackoffMs(options.refreshFailureBackoffMs);
  }

  async getDevelopmentFeed(
    request: Parameters<ISourceControlReader["getDevelopmentFeed"]>[0]
  ): Promise<DevelopmentFeed> {
    const cached = await this.cache.getDevelopmentFeed(request);
    if (cached && !cached.metadata.isStale) {
      return cached.value;
    }

    if (cached) {
      const key = lastKnownTaskDataStorageKeys.developmentFeed(request);
      this.refreshOnce(
        key,
        async () => {
          const fresh = await this.upstream.getDevelopmentFeed(request);
          await this.cache.setDevelopmentFeed(request, fresh, {
            ttlMs: this.options.developmentFeedTtlMs
          });
        }
      );
      return markStaleRefreshing(
        cached.value,
        cached.metadata,
        "Showing last-known source-control data while refreshing provider data.",
        this.refreshFailures.get(key)
      );
    }

    const key = lastKnownTaskDataStorageKeys.developmentFeed(request);
    return this.readOnce(this.developmentFeedColdReads, key, async () => {
      const fresh = await this.upstream.getDevelopmentFeed(request);
      await this.cache.setDevelopmentFeed(request, fresh, {
        ttlMs: this.options.developmentFeedTtlMs
      });
      return markFresh(fresh);
    });
  }

  async linkBranch(
    request: Parameters<ISourceControlReader["linkBranch"]>[0]
  ): Promise<BranchLink> {
    return this.upstream.linkBranch(request);
  }

  private refreshOnce(key: string, refresh: () => Promise<void>): void {
    if (this.shouldBackOffRefresh(key)) {
      return;
    }

    if (this.developmentFeedRefreshes.has(key)) {
      return;
    }

    const refreshPromise = refresh()
      .then(() => {
        this.refreshFailures.delete(key);
      })
      .catch((error: unknown) => {
        this.refreshFailures.set(key, {
          failedAtMs: this.now(),
          message: refreshFailureMessage(error)
        });
      })
      .finally(() => this.developmentFeedRefreshes.delete(key));
    this.developmentFeedRefreshes.set(key, refreshPromise);
  }

  private readOnce<TValue>(
    reads: Map<string, Promise<TValue>>,
    key: string,
    read: () => Promise<TValue>
  ): Promise<TValue> {
    const existing = reads.get(key);
    if (existing) {
      return existing;
    }

    const pending = read().finally(() => reads.delete(key));
    reads.set(key, pending);
    return pending;
  }

  private shouldBackOffRefresh(key: string): boolean {
    const failure = this.refreshFailures.get(key);
    return (
      failure !== undefined &&
      this.refreshFailureBackoffMs > 0 &&
      this.now() - failure.failedAtMs < this.refreshFailureBackoffMs
    );
  }
}

const markFresh = <TValue extends { readonly freshness?: ProviderDataFreshness }>(
  value: TValue
): TValue => ({
  ...value,
  freshness: {
    isStale: false,
    message: "Provider data is current.",
    providerUnreachable: false,
    source: "provider"
  }
});

const markStaleRefreshing = <TValue extends { readonly freshness?: ProviderDataFreshness }>(
  value: TValue,
  _metadata: LastKnownCacheMetadata,
  message: string,
  failure?: RefreshFailure
): TValue => ({
  ...value,
  freshness: {
    isStale: true,
    message: failure ? `${message} Last provider refresh failed: ${failure.message}` : message,
    providerUnreachable: failure !== undefined,
    source: "last-known"
  }
});

const normalizeBackoffMs = (value: number | undefined): number =>
  Number.isFinite(value) && Number(value) >= 0
    ? Number(value)
    : defaultRefreshFailureBackoffMs;

const refreshFailureMessage = (error: unknown): string => {
  if (error instanceof Error && error.message.trim().length > 0) {
    return redactSensitiveText(error.message);
  }

  if (typeof error === "string" && error.trim().length > 0) {
    return redactSensitiveText(error);
  }

  return "Provider refresh failed.";
};
