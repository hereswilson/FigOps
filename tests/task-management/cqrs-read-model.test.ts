import { describe, expect, it, vi } from "vitest";
import {
  AddCommentCommand,
  AddCommentHandler,
  GetTaskPanelReadModelHandler,
  GetTaskPanelReadModelQuery,
  InMemoryTaskWriter,
  MockSourceControlReader,
  StaticTaskProviderRegistry,
  TaskCommentAddedEvent
} from "@modules/task-management";
import { createTaskReaderFixture } from "./taskFixtures";

describe("task-management CQRS read models", () => {
  it("builds a task panel read model from item and source-control reads without UI shaping", async () => {
    const reader = createTaskReaderFixture({
      key: "ASANA-1201",
      title: "Checkout form",
      acceptanceCriteria: {
        format: "markdown",
        content: "Can submit the checkout form."
      }
    });
    const sourceControl = {
      getDevelopmentFeed: vi.fn(async () => ({
        itemId: "1201",
        pullRequests: [{ id: "17", title: "Checkout PR", status: "merged" as const, commitCount: 3 }],
        commits: [{ sha: "abc123", message: "Implement checkout form" }],
        branches: [{ name: "feature/checkout-form" }]
      })),
      linkBranch: vi.fn()
    };
    const registry = new StaticTaskProviderRegistry({
      asana: { reader, writer: new InMemoryTaskWriter(), sourceControl: new MockSourceControlReader() },
      github: { reader, writer: new InMemoryTaskWriter(), sourceControl }
    });
    const handler = new GetTaskPanelReadModelHandler(
      {
        resolve: async () => ({ provider: "asana", profile: { token: "asana-token" } }),
        resolveSourceControl: async () => ({
          provider: "github",
          profile: { token: "github-token", repository: "figops/app" }
        })
      },
      registry
    );

    await expect(handler.handle(new GetTaskPanelReadModelQuery("1201"))).resolves.toMatchObject({
      item: {
        key: "ASANA-1201",
        pullRequests: [{ id: "17", status: "merged" }]
      },
      acceptanceCriteria: {
        label: "Acceptance Criteria",
        isEmpty: false
      },
      developmentStatus: {
        pullRequestBadges: [
          {
            id: "17",
            label: "PR #17",
            statusLabel: "merged",
            ariaLabel: "PR 17 status merged with 3 commits"
          }
        ],
        commitMessages: ["Implement checkout form"],
        branchNames: ["feature/checkout-form"]
      }
    });
    expect(sourceControl.getDevelopmentFeed).toHaveBeenCalledOnce();
  });

  it("maps stale provider freshness into task panel badges", async () => {
    const reader = createTaskReaderFixture({
      key: "ASANA-1201",
      title: "Checkout form",
      freshness: {
        isStale: true,
        message: "Showing last-known task data because Asana could not be reached.",
        providerUnreachable: true,
        source: "last-known"
      }
    });
    const sourceControl = {
      getDevelopmentFeed: vi.fn(async () => ({
        itemId: "1201",
        pullRequests: [],
        commits: [],
        branches: [],
        freshness: {
          isStale: true,
          message: "Showing last-known source-control data because GitHub could not be reached.",
          providerUnreachable: true,
          source: "last-known" as const
        }
      })),
      linkBranch: vi.fn()
    };
    const registry = new StaticTaskProviderRegistry({
      asana: { reader, writer: new InMemoryTaskWriter(), sourceControl: new MockSourceControlReader() },
      github: { reader, writer: new InMemoryTaskWriter(), sourceControl }
    });
    const handler = new GetTaskPanelReadModelHandler(
      {
        resolve: async () => ({ provider: "asana", profile: { token: "asana-token" } }),
        resolveSourceControl: async () => ({
          provider: "github",
          profile: { token: "github-token", repository: "figops/app" }
        })
      },
      registry
    );

    await expect(handler.handle(new GetTaskPanelReadModelQuery("1201"))).resolves.toMatchObject({
      freshnessBadges: [
        {
          label: "Task data stale",
          tone: "warning",
          message: "Showing last-known task data because Asana could not be reached."
        },
        {
          label: "Source control stale",
          tone: "warning",
          message: "Showing last-known source-control data because GitHub could not be reached."
        }
      ]
    });
  });

  it("publishes command outcome events after successful task mutations", async () => {
    const reader = createTaskReaderFixture();
    const writer = new InMemoryTaskWriter();
    const sourceControl = new MockSourceControlReader();
    const registry = new StaticTaskProviderRegistry({
      "azure-devops": { reader, writer, sourceControl }
    });
    const published = vi.fn();
    const handler = new AddCommentHandler(
      {
        resolve: async () => ({
          provider: "azure-devops",
          organization: "org",
          project: "project",
          pat: "pat"
        }),
        resolveSourceControl: async () => ({
          provider: "azure-devops",
          organization: "org",
          project: "project",
          pat: "pat"
        })
      },
      registry,
      published
    );

    await expect(handler.handle(new AddCommentCommand("42", "Looks good."))).resolves.toBe(true);

    expect(published).toHaveBeenCalledWith(new TaskCommentAddedEvent("42", "azure-devops"));
  });
});
