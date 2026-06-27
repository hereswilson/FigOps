import { describe, expect, it } from "vitest";
import { InMemoryStorageProvider } from "@core/storage/InMemoryStorageProvider";
import type { DevelopmentFeed } from "@modules/task-management/Domain/TrackedItem";
import {
  StorageBackedLastKnownTaskDataCache,
  lastKnownTaskDataStorageKeys
} from "@modules/task-management/Infrastructure/StorageBackedLastKnownTaskDataCache";
import { trackedItemFixture } from "./taskFixtures";

const trackerConnection = {
  provider: "azure-devops" as const,
  organization: "figops",
  project: "web",
  repositoryId: "app",
  pat: "ado-secret"
};

const sourceControlConnection = {
  provider: "github" as const,
  profile: {
    repository: "figops/app",
    token: "ghp_secret"
  }
};

const developmentFeedFixture = (itemId = "42"): DevelopmentFeed => ({
  itemId,
  pullRequests: [{ id: "17", title: "Checkout PR", status: "open" }],
  commits: [{ sha: "abc123", message: "Implement checkout form" }],
  branches: [{ name: "feature/checkout" }]
});

describe("last-known task data cache", () => {
  it("returns last-known tracked items after their TTL with explicit stale metadata", async () => {
    let now = 1_000;
    const storage = new InMemoryStorageProvider();
    const cache = new StorageBackedLastKnownTaskDataCache(storage, () => now);
    const request = { itemId: "42", connection: trackerConnection };
    const item = trackedItemFixture({
      id: "42",
      key: "42",
      title: "Cached checkout form"
    });

    await cache.setTrackedItem(request, item, { ttlMs: 60_000 });

    await expect(cache.getTrackedItem(request)).resolves.toEqual({
      value: expect.objectContaining({ title: "Cached checkout form" }),
      metadata: {
        cachedAt: 1_000,
        expiresAt: 61_000,
        ttlMs: 60_000,
        ageMs: 0,
        isStale: false,
        refreshRecommended: false,
        refreshIntent: "none"
      }
    });

    now = 62_000;

    await expect(cache.getTrackedItem(request)).resolves.toEqual({
      value: expect.objectContaining({ title: "Cached checkout form" }),
      metadata: {
        cachedAt: 1_000,
        expiresAt: 61_000,
        ttlMs: 60_000,
        ageMs: 61_000,
        isStale: true,
        refreshRecommended: true,
        refreshIntent: "when-plugin-open"
      }
    });
  });

  it("returns last-known source-control feeds and partitions cache keys without secrets", async () => {
    let now = 10_000;
    const storage = new InMemoryStorageProvider();
    const cache = new StorageBackedLastKnownTaskDataCache(storage, () => now);
    const request = { itemId: "42", connection: sourceControlConnection };
    const otherRepositoryRequest = {
      itemId: "42",
      connection: {
        ...sourceControlConnection,
        profile: {
          ...sourceControlConnection.profile,
          repository: "figops/other-app"
        }
      }
    };

    await cache.setDevelopmentFeed(request, developmentFeedFixture("42"), { ttlMs: 5_000 });
    now = 16_000;

    await expect(cache.getDevelopmentFeed(request)).resolves.toEqual({
      value: developmentFeedFixture("42"),
      metadata: expect.objectContaining({
        isStale: true,
        refreshRecommended: true,
        refreshIntent: "when-plugin-open"
      })
    });
    await expect(cache.getDevelopmentFeed(otherRepositoryRequest)).resolves.toBeNull();

    const key = lastKnownTaskDataStorageKeys.developmentFeed(request);
    expect(key).toContain("figops%2Fapp");
    expect(key).not.toContain("ghp_secret");
  });

  it("returns last-known sprint coverage and partitions keys by linked item set without secrets", async () => {
    let now = 2_000;
    const storage = new InMemoryStorageProvider();
    const cache = new StorageBackedLastKnownTaskDataCache(storage, () => now);
    const request = {
      sprintName: "Sprint 12",
      connection: trackerConnection,
      linkedItemIds: ["43", "42"]
    };

    await cache.setSprintCoverage(
      request,
      {
        provider: "azure-devops",
        sprintName: "Sprint 12",
        totalItems: 4,
        linkedItems: 2,
        unlinkedItems: 2,
        coveragePercent: 50
      },
      { ttlMs: 1_000 }
    );
    now = 4_000;

    await expect(cache.getSprintCoverage(request)).resolves.toEqual({
      value: expect.objectContaining({
        sprintName: "Sprint 12",
        coveragePercent: 50
      }),
      metadata: expect.objectContaining({
        isStale: true,
        refreshIntent: "when-plugin-open"
      })
    });
    const key = lastKnownTaskDataStorageKeys.sprintCoverage(request);
    expect(key).toContain("Sprint%2012%7C42%2C43");
    expect(key).not.toContain("ado-secret");
  });

  it("treats corrupted last-known entries as misses and discards them", async () => {
    const storage = new InMemoryStorageProvider();
    const cache = new StorageBackedLastKnownTaskDataCache(storage, () => 1_000);
    const request = { itemId: "42", connection: trackerConnection };
    const key = lastKnownTaskDataStorageKeys.trackedItem(request);

    await storage.set(key, {
      version: 1,
      value: trackedItemFixture({ id: "42", key: "42" }),
      cachedAt: "not-a-number",
      ttlMs: 60_000
    });

    await expect(cache.getTrackedItem(request)).resolves.toBeNull();
    await expect(storage.get(key)).resolves.toBeNull();

    await storage.set(key, "");

    await expect(cache.getTrackedItem(request)).resolves.toBeNull();
    await expect(storage.get(key)).resolves.toBeNull();
  });
});
