import type { IStorageProvider } from "@core/storage/IStorageProvider";
import {
  describeLastKnownCacheEntry,
  type LastKnownCacheWriteOptions,
  type LastKnownData,
  type LastKnownDevelopmentFeedRequest,
  type LastKnownTaskDataCache
} from "../Domain/LastKnownTaskData";
import type { FetchTrackedItemRequest } from "../Domain/TaskPorts";
import type { SprintCoverageRequest } from "../Domain/TaskPorts";
import type { PlatformConnection } from "../Domain/TrackerConnection";
import type { DevelopmentFeed, SprintCoverage, TrackedItem } from "../Domain/TrackedItem";

const LAST_KNOWN_ENTRY_VERSION = 1;
const LAST_KNOWN_STORAGE_PREFIX = "figops.last-known";

interface LastKnownStorageEntry<TValue> {
  readonly version: typeof LAST_KNOWN_ENTRY_VERSION;
  readonly value: TValue;
  readonly cachedAt: number;
  readonly ttlMs: number;
}

export const lastKnownTaskDataStorageKeys = {
  trackedItem: (request: FetchTrackedItemRequest): string =>
    lastKnownStorageKey("task", request.connection, request.itemId),
  sprintCoverage: (request: SprintCoverageRequest): string =>
    lastKnownStorageKey(
      "sprint",
      request.connection,
      `${request.sprintName}|${Array.from(request.linkedItemIds).sort().join(",")}`
    ),
  developmentFeed: (request: LastKnownDevelopmentFeedRequest): string =>
    lastKnownStorageKey("source-control", request.connection, request.itemId)
} as const;

export class StorageBackedLastKnownTaskDataCache implements LastKnownTaskDataCache {
  constructor(
    private readonly storage: IStorageProvider,
    private readonly now: () => number = () => Date.now()
  ) {}

  async getTrackedItem(
    request: FetchTrackedItemRequest
  ): Promise<LastKnownData<TrackedItem> | null> {
    return this.get(lastKnownTaskDataStorageKeys.trackedItem(request));
  }

  async setTrackedItem(
    request: FetchTrackedItemRequest,
    value: TrackedItem,
    options: LastKnownCacheWriteOptions
  ): Promise<void> {
    await this.set(lastKnownTaskDataStorageKeys.trackedItem(request), value, options);
  }

  async getSprintCoverage(
    request: SprintCoverageRequest
  ): Promise<LastKnownData<SprintCoverage> | null> {
    return this.get(lastKnownTaskDataStorageKeys.sprintCoverage(request));
  }

  async setSprintCoverage(
    request: SprintCoverageRequest,
    value: SprintCoverage,
    options: LastKnownCacheWriteOptions
  ): Promise<void> {
    await this.set(lastKnownTaskDataStorageKeys.sprintCoverage(request), value, options);
  }

  async getDevelopmentFeed(
    request: LastKnownDevelopmentFeedRequest
  ): Promise<LastKnownData<DevelopmentFeed> | null> {
    return this.get(lastKnownTaskDataStorageKeys.developmentFeed(request));
  }

  async setDevelopmentFeed(
    request: LastKnownDevelopmentFeedRequest,
    value: DevelopmentFeed,
    options: LastKnownCacheWriteOptions
  ): Promise<void> {
    await this.set(lastKnownTaskDataStorageKeys.developmentFeed(request), value, options);
  }

  private async get<TValue>(key: string): Promise<LastKnownData<TValue> | null> {
    const entry = await this.storage.get<unknown>(key);
    if (entry === null) {
      return null;
    }

    if (!isLastKnownStorageEntry<TValue>(entry)) {
      await this.discardUnreadableEntry(key);
      return null;
    }

    return {
      value: entry.value,
      metadata: describeLastKnownCacheEntry({
        cachedAt: entry.cachedAt,
        ttlMs: entry.ttlMs,
        nowMs: this.now()
      })
    };
  }

  private async set<TValue>(
    key: string,
    value: TValue,
    options: LastKnownCacheWriteOptions
  ): Promise<void> {
    if (!Number.isFinite(options.ttlMs) || options.ttlMs < 0) {
      throw new Error("Last-known cache TTL must be a non-negative finite number of milliseconds.");
    }

    await this.storage.set<LastKnownStorageEntry<TValue>>(key, {
      version: LAST_KNOWN_ENTRY_VERSION,
      value,
      cachedAt: this.now(),
      ttlMs: options.ttlMs
    });
  }

  private async discardUnreadableEntry(key: string): Promise<void> {
    try {
      await this.storage.delete(key);
    } catch {
      // A broken storage delete should not turn a cache miss into a read failure.
    }
  }
}

const lastKnownStorageKey = (
  kind: "task" | "sprint" | "source-control",
  connection: PlatformConnection,
  itemId: string
): string =>
  [
    LAST_KNOWN_STORAGE_PREFIX,
    kind,
    encodeKeyPart(connection.provider),
    encodeKeyPart(connectionScope(connection)),
    encodeKeyPart(itemId)
  ].join(".");

const connectionScope = (connection: PlatformConnection): string => {
  const parts: string[] = [];

  for (const part of nonSecretConnectionScopeParts(connection)) {
    const trimmed = part.trim();
    if (trimmed.length > 0) {
      parts.push(trimmed);
    }
  }

  return parts.length ? parts.join("|") : "default";
};

const nonSecretConnectionScopeParts = (connection: PlatformConnection): readonly string[] => {
  if (connection.provider === "none") {
    return ["none"];
  }

  if ("profile" in connection) {
    return [
      connection.profile.baseUrl,
      connection.profile.organization,
      connection.profile.workspace,
      connection.profile.project,
      connection.profile.repository,
      connection.profile.apiVersion
    ].filter(isPresent);
  }

  if (connection.provider === "azure-devops") {
    return [
      connection.organization,
      connection.project,
      connection.repositoryId,
      connection.team
    ].filter(isPresent);
  }

  if (connection.provider === "azure-devops-server") {
    return [
      connection.serverUrl,
      connection.collection,
      connection.project,
      connection.repositoryId,
      connection.team,
      connection.apiVersion
    ].filter(isPresent);
  }

  if (connection.provider === "jira-cloud") {
    return [connection.siteUrl];
  }

  return [connection.baseUrl];
};

const encodeKeyPart = (part: string): string => encodeURIComponent(part);

const isPresent = (value: string | undefined): value is string =>
  typeof value === "string" && value.length > 0;

const isLastKnownStorageEntry = <TValue>(
  entry: unknown
): entry is LastKnownStorageEntry<TValue> => {
  if (typeof entry !== "object" || entry === null) {
    return false;
  }

  const candidate = entry as Partial<LastKnownStorageEntry<TValue>>;
  return (
    candidate.version === LAST_KNOWN_ENTRY_VERSION &&
    "value" in candidate &&
    typeof candidate.cachedAt === "number" &&
    Number.isFinite(candidate.cachedAt) &&
    typeof candidate.ttlMs === "number" &&
    Number.isFinite(candidate.ttlMs) &&
    candidate.ttlMs >= 0
  );
};
