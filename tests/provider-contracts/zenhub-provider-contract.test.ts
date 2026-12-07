import { describe, expect, it, vi } from "vitest";
import type { FetchLike, FetchResponseLike } from "@core/http/FetchLike";
import type { ExternalTrackerConnection } from "@modules/task-management/Domain/TrackerConnection";
import { ZenhubTrackerAdapter } from "@modules/task-management/Infrastructure/ZenhubTrackerAdapter";

type ZenhubConnection = ExternalTrackerConnection & { readonly provider: "zenhub" };

describe("Zenhub provider contract", () => {
  it("rejects unsafe Zenhub base URLs before dispatching provider requests", async () => {
    const fetcher = responseSequence([{ data: { issueByInfo: null } }]);

    await expect(
      new ZenhubTrackerAdapter(fetcher).fetchTrackedItem({
        connection: {
          ...zenhubConnection,
          profile: {
            ...zenhubConnection.profile,
            baseUrl: "file:///C:/Users/Wilson/token.txt"
          }
        },
        itemId: "42"
      })
    ).rejects.toThrow("Zenhub base URL is not trusted");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("filters unsafe Zenhub issue links and caps oversized provider text", async () => {
    const fetcher = responseSequence([
      {
        data: {
          issueByInfo: {
            id: "issue-node-42",
            number: 42,
            title: "A".repeat(8_000),
            state: "OPEN",
            body: "B".repeat(30_000),
            url: "https://evil.example.test/issues/42",
            htmlUrl: "https://github.com/figops/app/issues/42",
            permalink: "data:text/html,<script>alert(1)</script>"
          }
        }
      }
    ]);

    const item = await new ZenhubTrackerAdapter(fetcher).fetchTrackedItem({
      connection: zenhubConnection,
      itemId: "42"
    });

    expect(item.links).toEqual(["https://github.com/figops/app/issues/42"]);
    expect(item.title.length).toBeLessThanOrEqual(512);
    expect(item.title).toContain("[truncated]");
    expect(item.description?.length).toBeLessThanOrEqual(20_000);
    expect(item.description).toContain("[truncated]");
    expect(item.acceptanceCriteria?.content).toBe(item.description);
  });

  it("maps Zenhub issueByInfo DTOs into the shared tracked-item contract", async () => {
    const fetcher = responseSequence([
      {
        data: {
          issueByInfo: {
            id: "issue-node-42",
            number: 42,
            title: "Design checkout",
            state: "OPEN",
            body: "Acceptance Criteria",
            htmlUrl: "https://github.com/figops/app/issues/42",
            sprints: {
              nodes: [
                { id: "sprint-12", name: "Sprint 12" },
                { id: "sprint-13", name: "Sprint 13" }
              ]
            }
          }
        }
      }
    ]);

    await expect(
      new ZenhubTrackerAdapter(fetcher).fetchTrackedItem({
        connection: zenhubConnection,
        itemId: "42"
      })
    ).resolves.toEqual({
      acceptanceCriteria: { format: "markdown", content: "Acceptance Criteria" },
      branches: [],
      capabilities: {
        canReadBranches: false,
        canReadComments: false,
        canReadCommits: false,
        canReadPullRequests: false,
        canPushDesignSpec: false,
        canPushHandoffStatus: false,
        canWriteComments: false
      },
      comments: [],
      commits: [],
      description: "Acceptance Criteria",
      id: "issue-node-42",
      key: "42",
      links: ["https://github.com/figops/app/issues/42"],
      provider: "zenhub",
      pullRequests: [],
      sprint: "Sprint 12",
      state: "OPEN",
      title: "Design checkout"
    });

    expect(fetcher).toHaveBeenCalledWith(
      "https://api.zenhub.com/public/graphql",
      expect.objectContaining({
        headers: expect.objectContaining({
          Accept: "application/json",
          Authorization: "Bearer zenhub_contract",
          "Content-Type": "application/json"
        }),
        method: "POST"
      })
    );
    expect(graphQlCall(fetcher, 0).variables).toEqual({
      issueNumber: 42,
      repositoryGhId: 123456,
      workspaceId: "workspace-1"
    });
    expect(graphQlCall(fetcher, 0).query).toContain("issueByInfo");
  });

  it("reports not found when issueByInfo returns an empty result", async () => {
    const fetcher = responseSequence([{ data: { issueByInfo: null } }]);

    await expect(
      new ZenhubTrackerAdapter(fetcher).fetchTrackedItem({
        connection: zenhubConnection,
        itemId: "404"
      })
    ).rejects.toThrow("Zenhub issue 404 was not found.");
  });

  it("returns zero sprint coverage for an empty workspace result", async () => {
    const fetcher = responseSequence([
      {
        data: {
          workspace: {
            issues: {
              nodes: [],
              pageInfo: { hasNextPage: false, endCursor: null }
            }
          }
        }
      }
    ]);

    await expect(
      new ZenhubTrackerAdapter(fetcher).getSprintCoverage({
        connection: zenhubConnection,
        linkedItemIds: ["42"],
        sprintName: "Sprint 12"
      })
    ).resolves.toEqual({
      coveragePercent: 0,
      linkedItems: 0,
      provider: "zenhub",
      sprintName: "Sprint 12",
      totalItems: 0,
      unlinkedItems: 0
    });
  });

  it("paginates workspace issues and counts linked sprint issues by number, key, or id", async () => {
    const fetcher = responseSequence([
      {
        data: {
          workspace: {
            issues: {
              nodes: [
                {
                  id: "issue-node-1",
                  number: 1,
                  title: "Linked by number",
                  sprints: { nodes: [{ name: "Sprint 12" }] }
                },
                {
                  id: "issue-node-2",
                  number: 2,
                  title: "Wrong sprint",
                  sprints: { nodes: [{ name: "Backlog" }] }
                }
              ],
              pageInfo: { hasNextPage: true, endCursor: "cursor-1" }
            }
          }
        }
      },
      {
        data: {
          workspace: {
            issues: {
              nodes: [
                {
                  id: "issue-node-3",
                  number: 3,
                  title: "Linked by id",
                  sprints: { nodes: [{ name: "Sprint 12" }] }
                },
                {
                  id: "issue-node-4",
                  key: "ZH-4",
                  title: "Linked by key",
                  sprints: { nodes: [{ name: "Sprint 12" }] }
                }
              ],
              pageInfo: { hasNextPage: false, endCursor: null }
            }
          }
        }
      }
    ]);

    await expect(
      new ZenhubTrackerAdapter(fetcher).getSprintCoverage({
        connection: zenhubConnection,
        linkedItemIds: ["1", "issue-node-3", "ZH-4"],
        sprintName: "Sprint 12"
      })
    ).resolves.toEqual({
      coveragePercent: 100,
      linkedItems: 3,
      provider: "zenhub",
      sprintName: "Sprint 12",
      totalItems: 3,
      unlinkedItems: 0
    });

    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(graphQlCall(fetcher, 0).variables).toEqual({
      after: null,
      workspaceId: "workspace-1"
    });
    expect(graphQlCall(fetcher, 1).variables).toEqual({
      after: "cursor-1",
      workspaceId: "workspace-1"
    });
  });

  it("maps auth and rate-limit failures without replaying GraphQL POST requests", async () => {
    const authFetcher = responseSequence([{ ok: false, status: 401, statusText: "Unauthorized" }]);
    const rateLimitFetcher = responseSequence([
      { ok: false, status: 429, statusText: "Too Many Requests" }
    ]);

    await expect(
      new ZenhubTrackerAdapter(authFetcher).fetchTrackedItem({
        connection: zenhubConnection,
        itemId: "42"
      })
    ).rejects.toMatchObject({
      kind: "auth",
      name: "ProviderHttpError",
      provider: "Zenhub",
      status: 401
    });
    expect(authFetcher).toHaveBeenCalledTimes(1);

    await expect(
      new ZenhubTrackerAdapter(rateLimitFetcher).fetchTrackedItem({
        connection: zenhubConnection,
        itemId: "42"
      })
    ).rejects.toMatchObject({
      kind: "rate-limit",
      name: "ProviderHttpError",
      provider: "Zenhub",
      status: 429
    });
    expect(rateLimitFetcher).toHaveBeenCalledTimes(1);
  });

  it("rejects malformed Zenhub GraphQL DTOs before domain mapping", async () => {
    const fetcher = responseSequence([
      {
        data: {
          issueByInfo: {
            id: "issue-node-42",
            number: 42,
            title: 123,
            state: "OPEN"
          }
        }
      }
    ]);

    await expect(
      new ZenhubTrackerAdapter(fetcher).fetchTrackedItem({
        connection: zenhubConnection,
        itemId: "42"
      })
    ).rejects.toMatchObject({
      kind: "decode",
      name: "ProviderHttpError",
      provider: "Zenhub"
    });
  });
});

const zenhubConnection = {
  provider: "zenhub",
  profile: {
    repository: "123456",
    token: "zenhub_contract",
    workspace: "workspace-1"
  }
} satisfies ZenhubConnection;

interface FailedFixtureResponse {
  readonly ok: false;
  readonly status: number;
  readonly statusText: string;
}

type FixtureResponse = unknown | FailedFixtureResponse;

const responseSequence = (responses: readonly FixtureResponse[]): FetchLike => {
  let index = 0;
  return vi.fn(async () => {
    const response = responses[Math.min(index, responses.length - 1)];
    index += 1;

    if (isFailedResponse(response)) {
      return failed(response);
    }

    return ok(response);
  });
};

const graphQlCall = (
  fetcher: FetchLike,
  index: number
): { readonly query: string; readonly variables: Record<string, unknown> } => {
  const body = vi.mocked(fetcher).mock.calls[index]?.[1]?.body;
  expect(typeof body).toBe("string");
  return JSON.parse(body as string) as {
    readonly query: string;
    readonly variables: Record<string, unknown>;
  };
};

const ok = (json: unknown): FetchResponseLike => ({
  ok: true,
  status: 200,
  statusText: "OK",
  json: async () => json
});

const failed = (fixture: FailedFixtureResponse): FetchResponseLike => ({
  ok: false,
  status: fixture.status,
  statusText: fixture.statusText,
  json: async () => ({ message: fixture.statusText })
});

const isFailedResponse = (response: FixtureResponse): response is FailedFixtureResponse =>
  typeof response === "object" &&
  response !== null &&
  "ok" in response &&
  response.ok === false;
