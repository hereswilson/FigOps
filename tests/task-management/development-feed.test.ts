import { describe, expect, it } from "vitest";
import { mergeDevelopmentFeed } from "@modules/task-management/Domain/DevelopmentFeed";
import { trackedItemFixture } from "./taskFixtures";

describe("development feed merge", () => {
  it("merges source-control metadata into a tracked item without duplicating entries", () => {
    const item = trackedItemFixture({
      provider: "asana",
      id: "1201",
      key: "ASANA-1201",
      title: "Checkout",
      state: "Open",
      pullRequests: [{ id: "17", title: "Existing PR", status: "open" }],
      commits: [{ sha: "abc123", message: "Existing commit" }],
      branches: [{ name: "feature/checkout", latestCommitSha: "abc123" }],
      capabilities: {
        ...trackedItemFixture().capabilities,
        canReadPullRequests: false,
        canReadCommits: false,
        canReadBranches: false
      }
    });

    expect(
      mergeDevelopmentFeed(item, {
        itemId: "1201",
        pullRequests: [
          { id: "17", title: "Existing PR from feed", status: "merged" },
          { id: "18", title: "New PR", status: "open" }
        ],
        commits: [
          { sha: "abc123", message: "Duplicate commit" },
          { sha: "def456", message: "New commit" }
        ],
        branches: [
          { name: "feature/checkout", latestCommitSha: "abc123" },
          { name: "bugfix/padding", latestCommitSha: "def456" }
        ]
      })
    ).toMatchObject({
      pullRequests: [
        { id: "17", title: "Existing PR", status: "open" },
        { id: "18", title: "New PR", status: "open" }
      ],
      commits: [
        { sha: "abc123", message: "Existing commit" },
        { sha: "def456", message: "New commit" }
      ],
      branches: [
        { name: "feature/checkout" },
        { name: "bugfix/padding" }
      ],
      capabilities: {
        canReadPullRequests: true,
        canReadCommits: true,
        canReadBranches: true
      }
    });
  });
});
