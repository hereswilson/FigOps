import { describe, expect, it } from "vitest";
import { emptySelectionSnapshot } from "@core/figma/SelectionSnapshot";
import {
  FigmaCanvasLinkRepository,
  buildFigmaDevStatus,
  buildTrackedItemDevResourceLinks,
  createDefaultCapabilities
} from "@modules/task-management";

describe("task management figma canvas", () => {
  it("keeps empty selection snapshots valid", () => {
    expect(emptySelectionSnapshot()).toEqual({ selectedNodeIds: [], nodes: [] });
  });

  it("builds Figma Dev Resource links from tracked item development metadata", () => {
    expect(
      buildTrackedItemDevResourceLinks(
        {
          provider: "azure-devops",
          id: "42",
          key: "42",
          title: "Checkout",
          state: "Active",
          comments: [],
          pullRequests: [
            {
              id: "442",
              title: "Checkout PR",
              status: "merged",
              url: "https://dev.azure.com/org/project/_git/repo/pullrequest/442"
            }
          ],
          commits: [
            {
              sha: "abc123456",
              message: "Implement checkout",
              url: "https://dev.azure.com/org/project/_git/repo/commit/abc123456"
            }
          ],
          branches: [
            {
              name: "feature/checkout-form",
              url: "https://dev.azure.com/org/project/_git/repo?version=GBfeature%2Fcheckout-form"
            }
          ],
          links: ["https://dev.azure.com/org/project/_workitems/edit/42"],
          capabilities: createDefaultCapabilities()
        },
        "1:2"
      )
    ).toEqual([
      {
        nodeId: "1:2",
        name: "Azure DevOps 42",
        url: "https://dev.azure.com/org/project/_workitems/edit/42"
      },
      {
        nodeId: "1:2",
        name: "PR #442",
        url: "https://dev.azure.com/org/project/_git/repo/pullrequest/442"
      },
      {
        nodeId: "1:2",
        name: "Commit abc1234",
        url: "https://dev.azure.com/org/project/_git/repo/commit/abc123456"
      },
      {
        nodeId: "1:2",
        name: "Branch feature/checkout-form",
        url: "https://dev.azure.com/org/project/_git/repo?version=GBfeature%2Fcheckout-form"
      }
    ]);
  });

  it("filters unsafe provider-supplied URLs before creating Figma Dev Resources", () => {
    expect(
      buildTrackedItemDevResourceLinks(
        {
          provider: "github",
          id: "42",
          key: "42",
          title: "Checkout",
          state: "open",
          comments: [],
          pullRequests: [
            {
              id: "17",
              title: "Malicious PR",
              status: "open",
              url: "https://token:secret@github.com/figops/app/pull/17"
            },
            {
              id: "18",
              title: "Plain HTTP PR",
              status: "open",
              url: "http://github.com/figops/app/pull/18"
            },
            {
              id: "19",
              title: "Safe PR",
              status: "open",
              url: "https://github.com/figops/app/pull/19"
            }
          ],
          commits: [
            {
              sha: "abc123456",
              message: "Unsafe commit",
              url: "javascript:alert(1)"
            }
          ],
          branches: [
            {
              name: "feature/unsafe",
              url: "data:text/html,<script>alert(1)</script>"
            }
          ],
          links: [
            "file:///C:/secret.txt",
            "https://github.com/figops/app/issues/42",
            "https://github.com/figops/app/issues/42"
          ],
          capabilities: createDefaultCapabilities()
        },
        "1:2"
      )
    ).toEqual([
      {
        nodeId: "1:2",
        name: "GitHub 42",
        url: "https://github.com/figops/app/issues/42"
      },
      {
        nodeId: "1:2",
        name: "PR #19",
        url: "https://github.com/figops/app/pull/19"
      }
    ]);
  });

  it("attaches Figma Dev Resources when linking a canvas selection", async () => {
    const node = {
      id: "1:2",
      setPluginData: vi.fn(),
      setRelaunchData: vi.fn(),
      getDevResourcesAsync: vi.fn(async () => []),
      addDevResourceAsync: vi.fn(async () => undefined)
    };
    vi.stubGlobal("figma", {
      currentPage: {
        selection: [node]
      },
      getNodeById: vi.fn(() => node)
    });

    await new FigmaCanvasLinkRepository().linkSelection({
      item: {
        provider: "jira-cloud",
        id: "10000",
        key: "UX-12",
        title: "Checkout",
        state: "In Progress",
        comments: [],
        pullRequests: [],
        commits: [],
        branches: [],
        links: ["https://figops.atlassian.net/browse/UX-12"],
        capabilities: createDefaultCapabilities()
      },
      snapshot: { selectedNodeIds: ["1:2"], nodes: [] }
    });

    expect(node.addDevResourceAsync).toHaveBeenCalledWith(
      "https://figops.atlassian.net/browse/UX-12",
      "Jira Cloud UX-12"
    );
    vi.unstubAllGlobals();
  });

  it("uses async node lookup so dynamic-page Figma files can read linked canvas data", async () => {
    const node = {
      id: "1:2",
      getPluginData: vi.fn(() =>
        JSON.stringify({
          provider: "jira-cloud",
          id: "10000",
          key: "UX-12",
          title: "Checkout",
          state: "In Progress",
          comments: [],
          pullRequests: [],
          commits: [],
          branches: [],
          links: ["https://figops.atlassian.net/browse/UX-12"],
          capabilities: createDefaultCapabilities()
        })
      )
    };
    vi.stubGlobal("figma", {
      getNodeById: vi.fn(() => {
        throw new Error(
          "Cannot call with documentAccess: dynamic-page. Use figma.getNodeByIdAsync instead."
        );
      }),
      getNodeByIdAsync: vi.fn(async () => node)
    });

    await expect(
      new FigmaCanvasLinkRepository().getLinkedTask({
        selectedNodeId: "1:2",
        provider: "jira-cloud"
      })
    ).resolves.toMatchObject({
      key: "UX-12",
      provider: "jira-cloud"
    });
    expect(figma.getNodeByIdAsync).toHaveBeenCalledWith("1:2");

    vi.unstubAllGlobals();
  });

  it("returns null for corrupt, legacy, or oversized linked-task plugin data", async () => {
    const node = {
      id: "1:2",
      getPluginData: vi.fn()
    };
    vi.stubGlobal("figma", {
      getNodeById: vi.fn(() => node)
    });
    const repository = new FigmaCanvasLinkRepository();
    const oversizedStoredTask = JSON.stringify({
      provider: "jira-cloud",
      id: "10000",
      key: "UX-12",
      title: "Checkout",
      state: "In Progress",
      description: "x".repeat(40_000),
      comments: [],
      pullRequests: [],
      commits: [],
      branches: [],
      links: ["https://figops.atlassian.net/browse/UX-12"],
      capabilities: createDefaultCapabilities()
    });

    for (const raw of [
      "{not-json",
      JSON.stringify({ provider: "jira-cloud", taskId: "UX-12" }),
      oversizedStoredTask
    ]) {
      node.getPluginData.mockReturnValue(raw);

      await expect(
        repository.getLinkedTask({ selectedNodeId: "1:2", provider: "jira-cloud" })
      ).resolves.toBeNull();
    }

    vi.unstubAllGlobals();
  });

  it("sets native Figma dev status when syncing canvas status", async () => {
    expect(
      buildFigmaDevStatus({
        provider: "azure-devops",
        id: "42",
        key: "42",
        title: "Checkout",
        state: "Done",
        comments: [],
        pullRequests: [{ id: "442", title: "Checkout PR", status: "merged" }],
        commits: [],
        branches: [],
        links: [],
        capabilities: createDefaultCapabilities()
      })
    ).toEqual({
      type: "COMPLETED",
      description: "Azure DevOps 42: Done"
    });

    const node = {
      id: "1:2",
      devStatus: null,
      setPluginData: vi.fn(),
      setRelaunchData: vi.fn(),
      getDevResourcesAsync: vi.fn(async () => []),
      addDevResourceAsync: vi.fn(async () => undefined)
    };
    vi.stubGlobal("figma", {
      currentPage: {
        selection: [node]
      },
      getNodeById: vi.fn(() => node)
    });

    await new FigmaCanvasLinkRepository().syncStatus({
      item: {
        provider: "azure-devops",
        id: "42",
        key: "42",
        title: "Checkout",
        state: "Ready for dev",
        handoffStatus: "Design handoff ready",
        comments: [],
        pullRequests: [],
        commits: [],
        branches: [],
        links: [],
        capabilities: createDefaultCapabilities()
      },
      snapshot: { selectedNodeIds: ["1:2"], nodes: [] }
    });

    expect(node.devStatus).toEqual({
      type: "READY_FOR_DEV",
      description: "Azure DevOps 42: Design handoff ready"
    });
    vi.unstubAllGlobals();
  });

  it("links the captured selection snapshot even if the current selection changes", async () => {
    const capturedNode = {
      id: "1:2",
      setPluginData: vi.fn(),
      setRelaunchData: vi.fn(),
      getDevResourcesAsync: vi.fn(async () => []),
      addDevResourceAsync: vi.fn(async () => undefined)
    };
    const laterNode = {
      id: "3:4",
      setPluginData: vi.fn(),
      setRelaunchData: vi.fn(),
      getDevResourcesAsync: vi.fn(async () => []),
      addDevResourceAsync: vi.fn(async () => undefined)
    };
    vi.stubGlobal("figma", {
      currentPage: {
        selection: [laterNode]
      },
      getNodeById: vi.fn((nodeId: string) => (nodeId === "1:2" ? capturedNode : null))
    });

    await new FigmaCanvasLinkRepository().linkSelection({
      item: {
        provider: "jira-cloud",
        id: "10000",
        key: "UX-12",
        title: "Checkout",
        state: "In Progress",
        comments: [],
        pullRequests: [],
        commits: [],
        branches: [],
        links: ["https://figops.atlassian.net/browse/UX-12"],
        capabilities: createDefaultCapabilities()
      },
      snapshot: { selectedNodeIds: ["1:2"], nodes: [] }
    });

    expect(capturedNode.setPluginData).toHaveBeenCalled();
    expect(laterNode.setPluginData).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
