import { describe, expect, it, vi } from "vitest";
import { StorageBackedCacheProvider } from "@core/cache/StorageBackedCacheProvider";
import { InMemoryStorageProvider } from "@core/storage/InMemoryStorageProvider";
import {
  CachedTaskTrackerReader,
  FetchTrackedItemHandler,
  InMemoryCanvasLinkRepository,
  InMemoryTaskWriter,
  LinkSelectionToTaskHandler,
  MockSourceControlReader,
  MockTaskReader,
  StaticTaskProviderRegistry
} from "@modules/task-management";
import { createTaskReaderFixture } from "./taskFixtures";
import { adoConnection, adoResolver } from "./taskManagementTestHelpers";

describe("task management core", () => {
  it("fetches a tracked item through the provider registry", async () => {
    const reader = new MockTaskReader();
    const writer = new InMemoryTaskWriter();
    const sourceControl = new MockSourceControlReader();
    const sourceControlSpy = vi.spyOn(sourceControl, "getDevelopmentFeed");
    const registry = new StaticTaskProviderRegistry({
      "azure-devops": { reader, writer, sourceControl },
      "azure-devops-server": { reader, writer, sourceControl: new MockSourceControlReader() },
      "jira-cloud": { reader, writer, sourceControl: new MockSourceControlReader() },
      "jira-data-center": { reader, writer, sourceControl: new MockSourceControlReader() }
    });
    const handler = new FetchTrackedItemHandler(adoResolver(), registry);

    await expect(handler.handle({ type: "task.fetchTrackedItem", itemId: "123" })).resolves
      .toMatchObject({
        id: "123",
        title: "Build checkout form"
      });
    expect(sourceControlSpy).not.toHaveBeenCalled();
  });

  it("merges hybrid source-control metadata into fetched tracker items", async () => {
    const reader = createTaskReaderFixture({ title: "Checkout form" });
    const sourceControl = {
      getDevelopmentFeed: vi.fn(async () => ({
        itemId: "ASANA-1",
        pullRequests: [
          {
            id: "17",
            title: "Implement checkout form",
            status: "open" as const,
            url: "https://github.com/figops/app/pull/17"
          }
        ],
        commits: [
          {
            sha: "abc123",
            message: "Implement checkout form"
          }
        ],
        branches: [
          {
            name: "feature/checkout-form"
          }
        ]
      })),
      linkBranch: vi.fn()
    };
    const writer = new InMemoryTaskWriter();
    const registry = new StaticTaskProviderRegistry({
      asana: { reader, writer, sourceControl: new MockSourceControlReader() },
      github: { reader, writer, sourceControl }
    });
    const handler = new FetchTrackedItemHandler(
      {
        resolve: async () => ({
          provider: "asana",
          profile: { token: "asana-token" }
        }),
        resolveSourceControl: async () => ({
          provider: "github",
          profile: { token: "github-token", repository: "figops/app" }
        })
      },
      registry
    );

    await expect(
      handler.handle({ type: "task.fetchTrackedItem", itemId: "ASANA-1" })
    ).resolves.toMatchObject({
      provider: "asana",
      pullRequests: [{ id: "17", status: "open" }],
      commits: [{ sha: "abc123" }],
      branches: [{ name: "feature/checkout-form" }],
      capabilities: {
        canReadPullRequests: true,
        canReadCommits: true,
        canReadBranches: true
      }
    });
    expect(sourceControl.getDevelopmentFeed).toHaveBeenCalledWith(
      expect.objectContaining({
        itemId: "ASANA-1",
        connection: expect.objectContaining({ provider: "github" })
      })
    );
  });

  it("caches task reads locally with a TTL while preserving provider contracts", async () => {
    let now = 1_000;
    const upstream = createTaskReaderFixture();
    const reader = new CachedTaskTrackerReader(
      upstream,
      new StorageBackedCacheProvider(new InMemoryStorageProvider(), () => now),
      { trackedItemTtlSeconds: 60, sprintCoverageTtlSeconds: 30 }
    );
    const connection = {
      provider: "azure-devops" as const,
      organization: "org",
      project: "project",
      pat: "pat"
    };

    await expect(reader.fetchTrackedItem({ itemId: "42", connection })).resolves.toMatchObject({
      title: "Fetched 42"
    });
    await expect(reader.fetchTrackedItem({ itemId: "42", connection })).resolves.toMatchObject({
      title: "Fetched 42"
    });
    expect(upstream.fetchTrackedItem).toHaveBeenCalledTimes(1);

    now = 62_000;
    await reader.fetchTrackedItem({ itemId: "42", connection });
    expect(upstream.fetchTrackedItem).toHaveBeenCalledTimes(2);
  });

  it("partitions legacy cached task reads by non-secret connection scope", async () => {
    const upstream = createTaskReaderFixture((request) => ({
      title: `Fetched ${request.connection.provider}:${"project" in request.connection ? request.connection.project : "default"}:${request.itemId}`
    }));
    const reader = new CachedTaskTrackerReader(
      upstream,
      new StorageBackedCacheProvider(new InMemoryStorageProvider(), () => 1_000),
      { trackedItemTtlSeconds: 60, sprintCoverageTtlSeconds: 30 }
    );

    await expect(reader.fetchTrackedItem({
      itemId: "42",
      connection: {
        provider: "azure-devops",
        organization: "org",
        project: "web",
        pat: "pat-one"
      }
    })).resolves.toMatchObject({ title: "Fetched azure-devops:web:42" });
    await expect(reader.fetchTrackedItem({
      itemId: "42",
      connection: {
        provider: "azure-devops",
        organization: "org",
        project: "mobile",
        pat: "pat-two"
      }
    })).resolves.toMatchObject({ title: "Fetched azure-devops:mobile:42" });

    expect(upstream.fetchTrackedItem).toHaveBeenCalledTimes(2);
  });

  it("routes task write capabilities through separate registry ports", async () => {
    const reader = new MockTaskReader();
    const sourceControl = new MockSourceControlReader();
    const commentWriter = {
      addComment: vi.fn(async () => true)
    };
    const handoffStatusWriter = {
      pushHandoffStatus: vi.fn(async () => true)
    };
    const designSpecWriter = {
      pushDesignSpec: vi.fn(async () => true)
    };
    const registry = new StaticTaskProviderRegistry({
      "azure-devops": {
        reader,
        commentWriter,
        handoffStatusWriter,
        designSpecWriter,
        sourceControl
      }
    });

    await expect(
      registry.commentWriterFor("azure-devops").addComment({
        itemId: "42",
        markdownMessage: "Looks good.",
        connection: adoConnection()
      })
    ).resolves.toBe(true);
    await expect(
      registry.handoffStatusWriterFor("azure-devops").pushHandoffStatus({
        itemId: "42",
        status: "Ready",
        connection: adoConnection()
      })
    ).resolves.toBe(true);
    await expect(
      registry.designSpecWriterFor("azure-devops").pushDesignSpec({
        itemId: "42",
        markdownSpec: "Spec",
        designTokens: {},
        connection: adoConnection()
      })
    ).resolves.toBe(true);

    expect(commentWriter.addComment).toHaveBeenCalledOnce();
    expect(handoffStatusWriter.pushHandoffStatus).toHaveBeenCalledOnce();
    expect(designSpecWriter.pushDesignSpec).toHaveBeenCalledOnce();
  });

  it("links the current selection to a fetched tracked item", async () => {
    const reader = new MockTaskReader();
    const writer = new InMemoryTaskWriter();
    const registry = new StaticTaskProviderRegistry({
      "azure-devops": { reader, writer, sourceControl: new MockSourceControlReader() },
      "azure-devops-server": { reader, writer, sourceControl: new MockSourceControlReader() },
      "jira-cloud": { reader, writer, sourceControl: new MockSourceControlReader() },
      "jira-data-center": { reader, writer, sourceControl: new MockSourceControlReader() }
    });
    const fetchHandler = new FetchTrackedItemHandler(adoResolver(), registry);
    const links = new InMemoryCanvasLinkRepository();

    await new LinkSelectionToTaskHandler(
      fetchHandler,
      {
        getCurrentSelection: async () => ({
          selectedNodeIds: ["1:2"],
          nodes: []
        })
      },
      links
    ).handle({ type: "task.linkSelectionToTask", itemId: "123" });

    await expect(links.getLinkedTask({ selectedNodeId: "1:2" })).resolves.toMatchObject({
      id: "123"
    });
  });

});
