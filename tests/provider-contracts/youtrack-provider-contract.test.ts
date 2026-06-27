import { describe, expect, it, vi } from "vitest";
import type { FetchLike } from "@core/http/FetchLike";
import { defaultProviderPaginationPageBudget } from "@modules/task-management/Infrastructure/ProviderPaginationBudget";
import { YouTrackTrackerAdapter } from "@modules/task-management/Infrastructure/YouTrackTrackerAdapter";
import type { TrackerConnection } from "@modules/task-management/Domain/TrackerConnection";

describe("YouTrack provider adapter contract", () => {
  it("maps a YouTrack Cloud issue and comments into the tracked-item contract", async () => {
    const fetcher = fixtureFetcher({
      [`https://figops.youtrack.cloud/api/issues/WEB-42?fields=${encodedIssueFields}`]: {
        id: "2-42",
        idReadable: "WEB-42",
        summary: "Design checkout",
        description: "Acceptance Criteria",
        resolved: null,
        created: 1767225600000,
        updated: 1767315600000,
        project: { name: "Web" },
        tags: [{ name: "design" }],
        customFields: [
          { name: "State", value: { name: "In Progress" } },
          { name: "Sprint", value: { name: "Sprint 12" } },
          { name: "Acceptance Criteria", value: { text: "Checkout must validate cards." } }
        ]
      },
      [`https://figops.youtrack.cloud/api/issues/WEB-42/comments?fields=${encodedCommentFields}&%24top=100&%24skip=0`]: [
        {
          id: "4-1",
          text: "Ready for QA",
          created: 1767330000000,
          author: { fullName: "Designer", login: "designer" }
        }
      ]
    });
    const connection: TrackerConnection = {
      provider: "youtrack-cloud",
      profile: {
        baseUrl: "https://figops.youtrack.cloud",
        token: "perm:test-token"
      }
    };

    await expect(
      new YouTrackTrackerAdapter(fetcher).fetchTrackedItem({ connection, itemId: "WEB-42" })
    ).resolves.toEqual(
      expect.objectContaining({
        acceptanceCriteria: {
          content: "Checkout must validate cards.",
          format: "plain"
        },
        comments: [
          {
            author: "Designer",
            body: "Ready for QA",
            createdAt: "2026-01-02T05:00:00.000Z",
            id: "4-1"
          }
        ],
        description: "Acceptance Criteria",
        id: "2-42",
        key: "WEB-42",
        links: ["https://figops.youtrack.cloud/issue/WEB-42"],
        provider: "youtrack-cloud",
        sprint: "Sprint 12",
        state: "In Progress",
        title: "Design checkout"
      })
    );
    expect(fetcher).toHaveBeenCalledWith(
      expect.stringContaining("/api/issues/WEB-42?"),
      expect.objectContaining({
        headers: expect.objectContaining({
          Accept: "application/json",
          Authorization: "Bearer perm:test-token"
        })
      })
    );
  });

  it("uses YouTrack issue search pagination to calculate sprint coverage", async () => {
    const fetcher = fixtureFetcher({
      [`https://youtrack.company.test/api/issues?fields=${encodedCoverageFields}&%24top=100&%24skip=0&query=project%3A%20%7BWEB%7D%20Sprint%3A%20%7BSprint%2012%7D`]: [
        { id: "2-42", idReadable: "WEB-42", resolved: null },
        { id: "2-43", idReadable: "WEB-43", resolved: 1767400000000 }
      ],
      [`https://youtrack.company.test/api/issues?fields=${encodedCoverageFields}&%24top=100&%24skip=100&query=project%3A%20%7BWEB%7D%20Sprint%3A%20%7BSprint%2012%7D`]: [
        { id: "2-44", idReadable: "WEB-44", resolved: null }
      ],
      [`https://youtrack.company.test/api/issues?fields=${encodedCoverageFields}&%24top=100&%24skip=200&query=project%3A%20%7BWEB%7D%20Sprint%3A%20%7BSprint%2012%7D`]: []
    });
    const connection: TrackerConnection = {
      provider: "youtrack-server",
      profile: {
        baseUrl: "https://youtrack.company.test",
        project: "WEB",
        token: "perm:server-token"
      }
    };

    await expect(
      new YouTrackTrackerAdapter(fetcher).getSprintCoverage({
        connection,
        linkedItemIds: ["WEB-42", "2-44"],
        sprintName: "Sprint 12"
      })
    ).resolves.toEqual({
      coveragePercent: 67,
      linkedItems: 2,
      provider: "youtrack-server",
      sprintName: "Sprint 12",
      totalItems: 3,
      unlinkedItems: 1
    });
  });

  it("caps endless YouTrack issue search pagination", async () => {
    const fetcher = vi.fn(async () => ({
      ok: true,
      status: 200,
      statusText: "OK",
      json: async () =>
        Array.from({ length: 100 }, (_, index) => ({
          id: `2-${index}`,
          idReadable: `WEB-${index}`,
          resolved: null
        }))
    })) satisfies FetchLike;
    const connection: TrackerConnection = {
      provider: "youtrack-server",
      profile: {
        baseUrl: "https://youtrack.company.test",
        project: "WEB",
        token: "perm:server-token"
      }
    };

    await expect(
      new YouTrackTrackerAdapter(fetcher).getSprintCoverage({
        connection,
        linkedItemIds: [],
        sprintName: "Sprint 12"
      })
    ).rejects.toThrow(
      `YouTrack issue search exceeded the ${defaultProviderPaginationPageBudget} page provider pagination budget.`
    );
    expect(fetcher).toHaveBeenCalledTimes(defaultProviderPaginationPageBudget);
  });

  it("adds comments through the YouTrack issue comments endpoint", async () => {
    const fetcher = fixtureFetcher({
      [`https://figops.youtrack.cloud/api/issues/WEB-42/comments?fields=${encodedCommentWriteFields}`]:
        { id: "4-2" }
    });
    const connection: TrackerConnection = {
      provider: "youtrack-cloud",
      profile: {
        baseUrl: "https://figops.youtrack.cloud",
        token: "perm:test-token"
      }
    };

    await expect(
      new YouTrackTrackerAdapter(fetcher).addComment({
        connection,
        itemId: "WEB-42",
        markdownMessage: "Padding is off by 8px."
      })
    ).resolves.toBe(true);
    expect(fetcher).toHaveBeenCalledWith(
      expect.stringContaining("/api/issues/WEB-42/comments?"),
      expect.objectContaining({
        body: JSON.stringify({ text: "Padding is off by 8px." }),
        headers: expect.objectContaining({
          "Content-Type": "application/json"
        }),
        method: "POST"
      })
    );
  });

  it("maps auth and rate-limit responses into provider HTTP errors", async () => {
    const authFetcher = statusFetcher(401, "Unauthorized");
    const rateLimitFetcher = statusFetcher(429, "Too Many Requests");
    const connection: TrackerConnection = {
      provider: "youtrack-cloud",
      profile: {
        baseUrl: "https://figops.youtrack.cloud",
        token: "perm:test-token"
      }
    };

    await expect(
      new YouTrackTrackerAdapter(authFetcher).fetchTrackedItem({ connection, itemId: "WEB-42" })
    ).rejects.toMatchObject({
      kind: "auth",
      name: "ProviderHttpError",
      provider: "YouTrack"
    });
    await expect(
      new YouTrackTrackerAdapter(rateLimitFetcher).fetchTrackedItem({ connection, itemId: "WEB-42" })
    ).rejects.toMatchObject({
      kind: "rate-limit",
      name: "ProviderHttpError",
      provider: "YouTrack"
    });
  });

  it("rejects malformed YouTrack DTOs before domain mapping", async () => {
    const fetcher = fixtureFetcher({
      [`https://figops.youtrack.cloud/api/issues/WEB-42?fields=${encodedIssueFields}`]: {
        id: 42,
        idReadable: "WEB-42",
        summary: "Design checkout"
      },
      [`https://figops.youtrack.cloud/api/issues/WEB-42/comments?fields=${encodedCommentFields}&%24top=100&%24skip=0`]:
        []
    });
    const connection: TrackerConnection = {
      provider: "youtrack-cloud",
      profile: {
        baseUrl: "https://figops.youtrack.cloud",
        token: "perm:test-token"
      }
    };

    await expect(
      new YouTrackTrackerAdapter(fetcher).fetchTrackedItem({ connection, itemId: "WEB-42" })
    ).rejects.toMatchObject({
      kind: "decode",
      name: "ProviderHttpError",
      provider: "YouTrack"
    });
  });
});

const issueFields =
  "id,idReadable,summary,description,resolved,created,updated,project(name),tags(name),customFields(name,value(name,presentation,text,localizedName,isResolved))";
const commentFields = "id,text,created,author(fullName,login,email)";
const commentWriteFields = "id";
const coverageFields = "id,idReadable,resolved";

const encodedIssueFields = encodeURIComponent(issueFields);
const encodedCommentFields = encodeURIComponent(commentFields);
const encodedCommentWriteFields = encodeURIComponent(commentWriteFields);
const encodedCoverageFields = encodeURIComponent(coverageFields);

const fixtureFetcher = (fixtures: Record<string, unknown>): FetchLike =>
  vi.fn(async (input: string) => {
    if (!(input in fixtures)) {
      throw new Error(`Missing YouTrack fixture for ${input}`);
    }

    return {
      ok: true,
      status: 200,
      statusText: "OK",
      json: async () => fixtures[input]
    };
  });

const statusFetcher = (status: number, statusText: string): FetchLike =>
  vi.fn(async () => ({
    ok: false,
    status,
    statusText,
    json: async () => ({ error: statusText })
  }));
