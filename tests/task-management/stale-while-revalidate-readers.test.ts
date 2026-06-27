import { describe, expect, it, vi } from "vitest";
import { InMemoryStorageProvider } from "@core/storage/InMemoryStorageProvider";
import type {
  ISourceControlReader,
  ITaskTrackerReader
} from "@modules/task-management";
import {
  StaleWhileRevalidateSourceControlReader,
  StaleWhileRevalidateTaskTrackerReader,
  StorageBackedLastKnownTaskDataCache
} from "@modules/task-management";
import type { DevelopmentFeed } from "@modules/task-management/Domain/TrackedItem";
import type { SprintCoverage } from "@modules/task-management/Domain/TrackedItem";
import { trackedItemFixture } from "./taskFixtures";

const trackerConnection = {
  provider: "azure-devops" as const,
  organization: "figops",
  project: "web",
  pat: "secret"
};

const sourceControlConnection = {
  provider: "github" as const,
  profile: {
    repository: "figops/app",
    token: "secret"
  }
};

const feedFixture = (message = "Cached commit"): DevelopmentFeed => ({
  itemId: "42",
  pullRequests: [],
  commits: [{ sha: "abc123", message }],
  branches: []
});

const sprintFixture = (linkedItems = 3): SprintCoverage => ({
  provider: "azure-devops",
  sprintName: "Sprint 12",
  totalItems: 5,
  linkedItems,
  unlinkedItems: 5 - linkedItems,
  coveragePercent: linkedItems * 20
});

describe("stale-while-revalidate task data readers", () => {
  it("returns stale last-known tracked items when provider refresh fails", async () => {
    let now = 1_000;
    const cache = new StorageBackedLastKnownTaskDataCache(
      new InMemoryStorageProvider(),
      () => now
    );
    const request = { itemId: "42", connection: trackerConnection };
    const upstream: ITaskTrackerReader = {
      fetchTrackedItem: vi.fn(async () => {
        throw new Error("Provider unavailable");
      }),
      getSprintCoverage: vi.fn()
    };

    await cache.setTrackedItem(
      request,
      trackedItemFixture({ id: "42", key: "42", title: "Cached checkout form" }),
      { ttlMs: 1_000 }
    );
    now = 5_000;

    await expect(
      new StaleWhileRevalidateTaskTrackerReader(upstream, cache, { trackedItemTtlMs: 1_000 })
        .fetchTrackedItem(request)
    ).resolves.toMatchObject({
      title: "Cached checkout form"
    });
    expect(upstream.fetchTrackedItem).toHaveBeenCalledOnce();
  });

  it("surfaces tracked item refresh failures and backs off immediate retry attempts", async () => {
    let now = 1_000;
    const cache = new StorageBackedLastKnownTaskDataCache(
      new InMemoryStorageProvider(),
      () => now
    );
    const request = { itemId: "42", connection: trackerConnection };
    const upstream: ITaskTrackerReader = {
      fetchTrackedItem: vi.fn(async () => {
        throw new Error("Provider unavailable");
      }),
      getSprintCoverage: vi.fn()
    };
    const reader = new StaleWhileRevalidateTaskTrackerReader(upstream, cache, {
      trackedItemTtlMs: 1_000,
      refreshFailureBackoffMs: 10_000,
      now: () => now
    });

    await cache.setTrackedItem(
      request,
      trackedItemFixture({ id: "42", key: "42", title: "Cached checkout form" }),
      { ttlMs: 1_000 }
    );
    now = 5_000;

    await expect(reader.fetchTrackedItem(request)).resolves.toMatchObject({
      title: "Cached checkout form",
      freshness: {
        providerUnreachable: false
      }
    });
    expect(upstream.fetchTrackedItem).toHaveBeenCalledOnce();

    await vi.waitFor(async () => {
      await expect(reader.fetchTrackedItem(request)).resolves.toMatchObject({
        freshness: {
          providerUnreachable: true,
          source: "last-known"
        }
      });
    });
    expect(upstream.fetchTrackedItem).toHaveBeenCalledOnce();

    now = 14_999;
    await reader.fetchTrackedItem(request);
    expect(upstream.fetchTrackedItem).toHaveBeenCalledOnce();

    now = 15_001;
    await reader.fetchTrackedItem(request);
    expect(upstream.fetchTrackedItem).toHaveBeenCalledTimes(2);
  });

  it("refreshes stale tracked items when the provider is available", async () => {
    let now = 1_000;
    const cache = new StorageBackedLastKnownTaskDataCache(
      new InMemoryStorageProvider(),
      () => now
    );
    const request = { itemId: "42", connection: trackerConnection };
    const upstream: ITaskTrackerReader = {
      fetchTrackedItem: vi.fn(async () =>
        trackedItemFixture({ id: "42", key: "42", title: "Fresh checkout form" })
      ),
      getSprintCoverage: vi.fn()
    };

    await cache.setTrackedItem(
      request,
      trackedItemFixture({ id: "42", key: "42", title: "Cached checkout form" }),
      { ttlMs: 1_000 }
    );
    now = 5_000;

    await expect(
      new StaleWhileRevalidateTaskTrackerReader(upstream, cache, { trackedItemTtlMs: 1_000 })
        .fetchTrackedItem(request)
    ).resolves.toMatchObject({
      title: "Cached checkout form",
      freshness: {
        isStale: true,
        providerUnreachable: false,
        source: "last-known"
      }
    });
    await vi.waitFor(async () => {
      await expect(cache.getTrackedItem(request)).resolves.toMatchObject({
        value: expect.objectContaining({ title: "Fresh checkout form" }),
        metadata: expect.objectContaining({ isStale: false })
      });
    });
  });

  it("coalesces duplicate stale tracked item refreshes while returning last-known data", async () => {
    let now = 1_000;
    const cache = new StorageBackedLastKnownTaskDataCache(
      new InMemoryStorageProvider(),
      () => now
    );
    const request = { itemId: "42", connection: trackerConnection };
    let resolveFresh: (value: ReturnType<typeof trackedItemFixture>) => void = () => undefined;
    const upstream: ITaskTrackerReader = {
      fetchTrackedItem: vi.fn(
        () => new Promise<ReturnType<typeof trackedItemFixture>>((resolve) => {
          resolveFresh = resolve;
        })
      ),
      getSprintCoverage: vi.fn()
    };

    await cache.setTrackedItem(
      request,
      trackedItemFixture({ id: "42", key: "42", title: "Cached checkout form" }),
      { ttlMs: 1_000 }
    );
    now = 5_000;
    const reader = new StaleWhileRevalidateTaskTrackerReader(upstream, cache, {
      trackedItemTtlMs: 1_000
    });

    await expect(Promise.all([
      reader.fetchTrackedItem(request),
      reader.fetchTrackedItem(request)
    ])).resolves.toEqual([
      expect.objectContaining({ title: "Cached checkout form" }),
      expect.objectContaining({ title: "Cached checkout form" })
    ]);
    expect(upstream.fetchTrackedItem).toHaveBeenCalledOnce();

    resolveFresh(trackedItemFixture({ id: "42", key: "42", title: "Fresh checkout form" }));
    await vi.waitFor(async () => {
      await expect(cache.getTrackedItem(request)).resolves.toMatchObject({
        value: expect.objectContaining({ title: "Fresh checkout form" })
      });
    });
  });

  it("coalesces concurrent cold tracked item reads for the same provider key", async () => {
    const cache = new StorageBackedLastKnownTaskDataCache(new InMemoryStorageProvider());
    const request = { itemId: "42", connection: trackerConnection };
    const upstream: ITaskTrackerReader = {
      fetchTrackedItem: vi.fn(async () =>
        trackedItemFixture({ id: "42", key: "42", title: "Fresh checkout form" })
      ),
      getSprintCoverage: vi.fn()
    };
    const reader = new StaleWhileRevalidateTaskTrackerReader(upstream, cache, {
      trackedItemTtlMs: 1_000
    });

    const [first, second] = await Promise.all([
      reader.fetchTrackedItem(request),
      reader.fetchTrackedItem(request)
    ]);

    expect(first).toMatchObject({ title: "Fresh checkout form" });
    expect(second).toEqual(first);
    expect(upstream.fetchTrackedItem).toHaveBeenCalledOnce();
  });

  it("returns stale last-known source-control feeds when provider refresh fails", async () => {
    let now = 1_000;
    const cache = new StorageBackedLastKnownTaskDataCache(
      new InMemoryStorageProvider(),
      () => now
    );
    const request = { itemId: "42", connection: sourceControlConnection };
    const upstream: ISourceControlReader = {
      getDevelopmentFeed: vi.fn(async () => {
        throw new Error("Git provider unavailable");
      }),
      linkBranch: vi.fn()
    };

    await cache.setDevelopmentFeed(request, feedFixture(), { ttlMs: 1_000 });
    now = 5_000;

    await expect(
      new StaleWhileRevalidateSourceControlReader(upstream, cache, { developmentFeedTtlMs: 1_000 })
        .getDevelopmentFeed(request)
    ).resolves.toEqual({
      ...feedFixture(),
      freshness: {
        isStale: true,
        message: "Showing last-known source-control data while refreshing provider data.",
        providerUnreachable: false,
        source: "last-known"
      }
    });
    expect(upstream.getDevelopmentFeed).toHaveBeenCalledOnce();
  });

  it("coalesces concurrent cold source-control feed reads for the same provider key", async () => {
    const cache = new StorageBackedLastKnownTaskDataCache(new InMemoryStorageProvider());
    const request = { itemId: "42", connection: sourceControlConnection };
    const upstream: ISourceControlReader = {
      getDevelopmentFeed: vi.fn(async () => feedFixture("Fresh commit")),
      linkBranch: vi.fn()
    };
    const reader = new StaleWhileRevalidateSourceControlReader(upstream, cache, {
      developmentFeedTtlMs: 1_000
    });

    const [first, second] = await Promise.all([
      reader.getDevelopmentFeed(request),
      reader.getDevelopmentFeed(request)
    ]);

    expect(first).toMatchObject({ commits: [{ message: "Fresh commit", sha: "abc123" }] });
    expect(second).toEqual(first);
    expect(upstream.getDevelopmentFeed).toHaveBeenCalledOnce();
  });

  it("returns stale last-known sprint coverage when provider refresh fails", async () => {
    let now = 1_000;
    const cache = new StorageBackedLastKnownTaskDataCache(
      new InMemoryStorageProvider(),
      () => now
    );
    const request = {
      sprintName: "Sprint 12",
      connection: trackerConnection,
      linkedItemIds: ["42", "43"]
    };
    const upstream: ITaskTrackerReader = {
      fetchTrackedItem: vi.fn(),
      getSprintCoverage: vi.fn(async () => {
        throw new Error("Provider unavailable");
      })
    };

    await cache.setSprintCoverage(request, sprintFixture(), { ttlMs: 1_000 });
    now = 5_000;

    await expect(
      new StaleWhileRevalidateTaskTrackerReader(upstream, cache, { trackedItemTtlMs: 1_000 })
        .getSprintCoverage(request)
    ).resolves.toMatchObject({
      sprintName: "Sprint 12",
      linkedItems: 3,
      freshness: {
        isStale: true,
        providerUnreachable: false,
        source: "last-known"
      }
    });
    expect(upstream.getSprintCoverage).toHaveBeenCalledOnce();
  });
});
