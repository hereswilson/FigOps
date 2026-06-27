import { describe, expect, it, vi } from "vitest";
import { StorageBackedCacheProvider } from "@core/cache/StorageBackedCacheProvider";
import { InMemoryStorageProvider } from "@core/storage/InMemoryStorageProvider";
import type {
  FetchTrackedItemRequest,
  ITaskTrackerReader
} from "@modules/task-management/Domain/TaskPorts";
import type {
  SprintCoverage,
  TrackedItem
} from "@modules/task-management/Domain/TrackedItem";
import { createDefaultCapabilities } from "@modules/task-management/Domain/TrackedItem";
import {
  ProviderReadDiagnosticsTaskTrackerReader,
  ReadThroughTaskTrackerReaderDecorator,
  type ProviderReadDiagnosticEvent
} from "@modules/task-management/Infrastructure/ProviderReaderDecorators";

const connection = {
  provider: "azure-devops" as const,
  organization: "figops",
  project: "web",
  pat: "secret-token"
};

const trackedItem = (overrides: Partial<TrackedItem> = {}): TrackedItem => ({
  provider: "azure-devops",
  id: "42",
  key: "ADO-42",
  title: "Checkout form",
  state: "Active",
  comments: [],
  pullRequests: [],
  commits: [],
  branches: [],
  links: [],
  capabilities: createDefaultCapabilities(),
  ...overrides
});

const sprintCoverage = (overrides: Partial<SprintCoverage> = {}): SprintCoverage => ({
  provider: "azure-devops",
  sprintName: "Sprint 12",
  totalItems: 4,
  linkedItems: 3,
  unlinkedItems: 1,
  coveragePercent: 75,
  ...overrides
});

describe("provider reader decorator pattern", () => {
  it("stacks read-through cache and diagnostics without changing adapter return shape", async () => {
    let now = 1_000;
    const freshItem = trackedItem();
    const upstream: ITaskTrackerReader = {
      fetchTrackedItem: vi.fn(async () => freshItem),
      getSprintCoverage: vi.fn(async () => sprintCoverage())
    };
    const events: ProviderReadDiagnosticEvent[] = [];
    const diagnostics = {
      record: vi.fn(async (event: ProviderReadDiagnosticEvent) => {
        events.push(event);
      })
    };
    const reader = new ProviderReadDiagnosticsTaskTrackerReader(
      new ReadThroughTaskTrackerReaderDecorator(
        upstream,
        new StorageBackedCacheProvider(new InMemoryStorageProvider(), () => now),
        { trackedItemTtlSeconds: 60, sprintCoverageTtlSeconds: 30 }
      ),
      diagnostics
    );
    const request: FetchTrackedItemRequest = { itemId: "42", connection };

    await expect(reader.fetchTrackedItem(request)).resolves.toEqual(freshItem);
    now = 30_000;
    await expect(reader.fetchTrackedItem(request)).resolves.toEqual(freshItem);

    expect(upstream.fetchTrackedItem).toHaveBeenCalledTimes(1);
    expect(diagnostics.record).toHaveBeenCalledTimes(2);
    expect(events).toEqual([
      {
        itemId: "42",
        operation: "fetchTrackedItem",
        provider: "azure-devops",
        status: "succeeded"
      },
      {
        itemId: "42",
        operation: "fetchTrackedItem",
        provider: "azure-devops",
        status: "succeeded"
      }
    ]);
  });

  it("reports redacted degraded reads while rethrowing the original provider error", async () => {
    const providerError = new Error(
      "GET https://ado.example.test/items/42?pat=super-secret failed with Authorization: Bearer ghp_thisTokenLeaks123"
    );
    const upstream: ITaskTrackerReader = {
      fetchTrackedItem: vi.fn(async () => {
        throw providerError;
      }),
      getSprintCoverage: vi.fn(async () => sprintCoverage())
    };
    const events: ProviderReadDiagnosticEvent[] = [];
    const reader = new ProviderReadDiagnosticsTaskTrackerReader(upstream, {
      record: vi.fn(async (event: ProviderReadDiagnosticEvent) => {
        events.push(event);
      })
    });

    await expect(reader.fetchTrackedItem({ itemId: "42", connection })).rejects.toBe(
      providerError
    );

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      itemId: "42",
      message:
        "GET https://ado.example.test/items/42?pat=[redacted] failed with Authorization: Bearer [redacted]",
      operation: "fetchTrackedItem",
      provider: "azure-devops",
      status: "degraded"
    });
    expect(events[0]?.message).not.toContain("super-secret");
    expect(events[0]?.message).not.toContain("ghp_thisTokenLeaks123");
  });
});
