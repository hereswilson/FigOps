import type { ITaskTrackerReader } from "../Domain/TaskPorts";
import { createDefaultCapabilities, type TrackedItem } from "../Domain/TrackedItem";

export class MockTaskReader implements ITaskTrackerReader {
  constructor(private readonly items: readonly TrackedItem[] = [mockTrackedItem]) {}

  async fetchTrackedItem(request: Parameters<ITaskTrackerReader["fetchTrackedItem"]>[0]) {
    return (
      this.items.find((item) => item.id === request.itemId || item.key === request.itemId) ??
      mockTrackedItem
    );
  }

  async getSprintCoverage(request: Parameters<ITaskTrackerReader["getSprintCoverage"]>[0]) {
    const linked = request.linkedItemIds.length;
    const total = Math.max(linked, 4);
    return {
      provider: request.connection.provider,
      sprintName: request.sprintName,
      totalItems: total,
      linkedItems: linked,
      unlinkedItems: total - linked,
      coveragePercent: Math.round((linked / total) * 100)
    };
  }
}

const mockTrackedItem: TrackedItem = {
  provider: "azure-devops",
  id: "123",
  key: "123",
  title: "Build checkout form",
  state: "Active",
  description: "Customer can submit a checkout form.",
  acceptanceCriteria: {
    format: "html",
    content: "<ul><li>Submit button is disabled until the form is valid.</li></ul>"
  },
  sprint: "Sprint 12",
  handoffStatus: "Design linked",
  comments: [],
  pullRequests: [
    {
      id: "442",
      title: "PR #442",
      status: "merged",
      commitCount: 3
    }
  ],
  commits: [
    {
      sha: "abc123",
      message: "Wire checkout form"
    }
  ],
  branches: [
    {
      name: "feature/checkout-form"
    }
  ],
  links: [],
  capabilities: createDefaultCapabilities({
    canReadPullRequests: true,
    canReadCommits: true,
    canReadBranches: true
  })
};
