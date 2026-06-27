import type {
  FetchTrackedItemRequest,
  ISourceControlReader,
  SprintCoverageRequest
} from "./TaskPorts";
import type { DevelopmentFeed, SprintCoverage, TrackedItem } from "./TrackedItem";

export type LastKnownRefreshIntent = "none" | "when-plugin-open";

export interface LastKnownCacheMetadata {
  readonly cachedAt: number;
  readonly expiresAt: number;
  readonly ttlMs: number;
  readonly ageMs: number;
  readonly isStale: boolean;
  readonly refreshRecommended: boolean;
  readonly refreshIntent: LastKnownRefreshIntent;
}

export interface LastKnownData<TValue> {
  readonly value: TValue;
  readonly metadata: LastKnownCacheMetadata;
}

export interface LastKnownCacheWriteOptions {
  readonly ttlMs: number;
}

export type LastKnownDevelopmentFeedRequest = Parameters<
  ISourceControlReader["getDevelopmentFeed"]
>[0];

export interface LastKnownTaskDataCache {
  getTrackedItem(
    request: FetchTrackedItemRequest
  ): Promise<LastKnownData<TrackedItem> | null>;

  setTrackedItem(
    request: FetchTrackedItemRequest,
    value: TrackedItem,
    options: LastKnownCacheWriteOptions
  ): Promise<void>;

  getSprintCoverage(
    request: SprintCoverageRequest
  ): Promise<LastKnownData<SprintCoverage> | null>;

  setSprintCoverage(
    request: SprintCoverageRequest,
    value: SprintCoverage,
    options: LastKnownCacheWriteOptions
  ): Promise<void>;

  getDevelopmentFeed(
    request: LastKnownDevelopmentFeedRequest
  ): Promise<LastKnownData<DevelopmentFeed> | null>;

  setDevelopmentFeed(
    request: LastKnownDevelopmentFeedRequest,
    value: DevelopmentFeed,
    options: LastKnownCacheWriteOptions
  ): Promise<void>;
}

export interface LastKnownCacheMetadataInput {
  readonly cachedAt: number;
  readonly ttlMs: number;
  readonly nowMs: number;
}

export const describeLastKnownCacheEntry = ({
  cachedAt,
  ttlMs,
  nowMs
}: LastKnownCacheMetadataInput): LastKnownCacheMetadata => {
  const expiresAt = cachedAt + ttlMs;
  const ageMs = Math.max(0, nowMs - cachedAt);
  const isStale = nowMs >= expiresAt;

  return {
    cachedAt,
    expiresAt,
    ttlMs,
    ageMs,
    isStale,
    refreshRecommended: isStale,
    refreshIntent: isStale ? "when-plugin-open" : "none"
  };
};
