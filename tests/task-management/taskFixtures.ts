import { vi } from "vitest";
import {
  createDefaultCapabilities,
  type FetchTrackedItemRequest,
  type ITaskTrackerReader,
  type TrackedItem
} from "@modules/task-management";

export const trackedItemFixture = (overrides: Partial<TrackedItem> = {}): TrackedItem => ({
  provider: "azure-devops",
  id: "123",
  key: "123",
  title: "Build checkout form",
  state: "Active",
  comments: [],
  pullRequests: [],
  commits: [],
  branches: [],
  links: [],
  capabilities: createDefaultCapabilities(),
  ...overrides
});

export const createTaskReaderFixture = (
  overrides: Partial<TrackedItem> | ((request: FetchTrackedItemRequest) => Partial<TrackedItem>) = {}
): ITaskTrackerReader => {
  const overridesForRequest =
    typeof overrides === "function" ? overrides : () => overrides;

  return {
    fetchTrackedItem: vi.fn(async (request) =>
      trackedItemFixture({
        provider: request.connection.provider,
        id: request.itemId,
        key: request.itemId,
        title: `Fetched ${request.itemId}`,
        ...overridesForRequest(request)
      })
    ),
    getSprintCoverage: vi.fn(async (request) => ({
      provider: request.connection.provider,
      sprintName: request.sprintName,
      totalItems: 1,
      linkedItems: 1,
      unlinkedItems: 0,
      coveragePercent: 100
    }))
  };
};
