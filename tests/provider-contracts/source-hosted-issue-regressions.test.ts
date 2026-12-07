import { describe, expect, it, vi } from "vitest";
import type { FetchLike } from "@core/http/FetchLike";
import type { TrackerConnection } from "@modules/task-management/Domain/TrackerConnection";
import {
  GitHubIssueTrackerAdapter,
  GitLabIssueTrackerAdapter
} from "@modules/task-management/Infrastructure/SourceHostedIssueTrackerAdapters";
import { defaultProviderPaginationPageBudget } from "@modules/task-management/Infrastructure/ProviderPaginationBudget";

const providers = [
  {
    adapter: GitHubIssueTrackerAdapter,
    connection: { provider: "github", profile: { repository: "figops/app", token: "fixture-only" } },
    base: "https://api.github.com/repos/figops/app/issues",
    localId: "number",
    commentPath: "comments",
    header: { Authorization: "Bearer fixture-only", "X-GitHub-Api-Version": "2022-11-28" },
    filter: "labels"
  },
  {
    adapter: GitHubIssueTrackerAdapter,
    connection: { provider: "github-enterprise-server", profile: { baseUrl: "https://ghe.company.test/api/v3", repository: "figops/app", token: "fixture-only" } },
    base: "https://ghe.company.test/api/v3/repos/figops/app/issues",
    localId: "number",
    commentPath: "comments",
    header: { Authorization: "Bearer fixture-only", "X-GitHub-Api-Version": "2022-11-28" },
    filter: "labels"
  },
  {
    adapter: GitLabIssueTrackerAdapter,
    connection: { provider: "gitlab", profile: { repository: "figops/app", token: "fixture-only" } },
    base: "https://gitlab.com/api/v4/projects/figops%2Fapp/issues",
    localId: "iid",
    commentPath: "notes",
    header: { "PRIVATE-TOKEN": "fixture-only" },
    filter: "iteration_title"
  },
  {
    adapter: GitLabIssueTrackerAdapter,
    connection: { provider: "gitlab-self-managed", profile: { baseUrl: "https://gitlab.company.test", repository: "figops/app", token: "fixture-only" } },
    base: "https://gitlab.company.test/api/v4/projects/figops%2Fapp/issues",
    localId: "iid",
    commentPath: "notes",
    header: { "PRIVATE-TOKEN": "fixture-only" },
    filter: "iteration_title"
  }
] as const satisfies readonly { adapter: typeof GitHubIssueTrackerAdapter | typeof GitLabIssueTrackerAdapter; connection: TrackerConnection; base: string; localId: string; commentPath: string; header: Record<string, string>; filter: string }[];

const response = (fixture: unknown): Awaited<ReturnType<FetchLike>> => ({
  ok: true,
  status: 200,
  statusText: "OK",
  json: async () => fixture
});

describe.each(providers)("$connection.provider issue regressions", (provider) => {
  it("returns an actionable ID for subsequent reads, comments, handoff status, and coverage", async () => {
    const fetcher = vi.fn<FetchLike>(async (url, init) => {
      if (init?.method === "POST" || init?.method === "PUT") return response({});
      if (url.includes(`/${provider.commentPath}`)) return response([]);
      if (url.includes("?")) return response([{ id: 9001, [provider.localId]: 42 }]);
      return response({ id: 9001, [provider.localId]: 42, title: "Fixture issue" });
    });
    const adapter = new provider.adapter(fetcher);
    const connection = provider.connection;
    const item = await adapter.fetchTrackedItem({ connection, itemId: "42" });
    expect(item).toMatchObject({ id: "42", key: "42" });
    await adapter.fetchTrackedItem({ connection, itemId: item.id });
    await adapter.addComment({ connection, itemId: item.id, markdownMessage: "Fixture comment" });
    await adapter.pushHandoffStatus({ connection, itemId: item.id, status: "Ready" });
    await expect(adapter.getSprintCoverage({ connection, sprintName: "Sprint 12", linkedItemIds: [item.id] }))
      .resolves.toMatchObject({ totalItems: 1, linkedItems: 1, coveragePercent: 100 });
    expect(fetcher).toHaveBeenCalledWith(`${provider.base}/42/${provider.commentPath}`, expect.objectContaining({
      method: "POST", headers: expect.objectContaining(provider.header)
    }));
    expect(fetcher.mock.calls.every(([url]) => !url.includes("/9001"))).toBe(true);
  });

  it("uses the requested actionable ID when the DTO omits its local ID", async () => {
    const fetcher = vi.fn<FetchLike>(async (url) => response(
      url.endsWith(`/${provider.commentPath}`) ? [] : { id: 9001, title: "Fixture issue" }
    ));
    await expect(new provider.adapter(fetcher).fetchTrackedItem({ connection: provider.connection, itemId: "42" }))
      .resolves.toMatchObject({ id: "42", key: "42" });
  });

  it("collects coverage beyond 100 results without following malicious pagination links", async () => {
    const fetcher = vi.fn<FetchLike>(async (input) => {
      const url = new URL(input);
      const page = Number(url.searchParams.get("page") ?? "1");
      const fixture = page === 1
        ? Array.from({ length: 100 }, (_, index) => ({ id: 9000 + index, [provider.localId]: index + 1,
          ...(provider.localId === "number" && index === 0 ? { pull_request: {} } : {}) }))
        : [{ id: 9101, [provider.localId]: 101 }];
      expect(url.origin + url.pathname).toBe(provider.base);
      expect(url.searchParams.get(provider.filter)).toBe("Sprint 12");
      expect(url.searchParams.get("per_page")).toBe("100");
      expect(page).toBeLessThanOrEqual(2);
      return { ...response(fixture), headers: { get: (name) => name.toLowerCase() === "link"
        ? '<https://untrusted.example.test/steal>; rel="next"' : null } };
    });
    const totalItems = provider.localId === "number" ? 100 : 101;
    await expect(new provider.adapter(fetcher).getSprintCoverage({
      connection: provider.connection, sprintName: "Sprint 12", linkedItemIds: ["100", "101", "9101"]
    })).resolves.toMatchObject({ totalItems, linkedItems: 2, unlinkedItems: totalItems - 2 });
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher.mock.calls.map(([url]) => new URL(url).searchParams.get("page") ?? "1")).toEqual(["1", "2"]);
    for (const [, init] of fetcher.mock.calls) expect(init?.headers).toMatchObject(provider.header);
  });

  it("fetches the terminal empty page for an exact multiple of 100", async () => {
    const fetcher = vi.fn<FetchLike>(async (url) => response(new URL(url).searchParams.has("page")
      ? [] : Array.from({ length: 100 }, (_, index) => ({ [provider.localId]: index + 1 }))));
    await expect(new provider.adapter(fetcher).getSprintCoverage({
      connection: provider.connection, sprintName: "Sprint 12", linkedItemIds: []
    })).resolves.toMatchObject({ totalItems: 100 });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("fails closed at the shared page budget instead of returning partial coverage", async () => {
    const fetcher = vi.fn<FetchLike>(async (url) => {
      const page = Number(new URL(url).searchParams.get("page") ?? "1");
      return response(Array.from({ length: 100 }, (_, index) => ({ [provider.localId]: page * 100 + index })));
    });
    await expect(new provider.adapter(fetcher).getSprintCoverage({
      connection: provider.connection, sprintName: "Sprint 12", linkedItemIds: []
    })).rejects.toMatchObject({ kind: "payload", message: expect.stringContaining(`${defaultProviderPaginationPageBudget} page`) });
    expect(fetcher).toHaveBeenCalledTimes(defaultProviderPaginationPageBudget);
  });
});
