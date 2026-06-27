import { describe, expect, it, vi } from "vitest";
import type { FetchLike } from "@core/http/FetchLike";
import { defaultProviderPaginationPageBudget } from "@modules/task-management/Infrastructure/ProviderPaginationBudget";
import type { TrackerConnection } from "@modules/task-management/Domain/TrackerConnection";
import {
  CodaTrackerAdapter,
  NotionTrackerAdapter
} from "@modules/task-management/Infrastructure/WorkspaceDocsTrackerAdapters";

describe("workspace/docs issue-tracker provider contracts", () => {
  it("maps Notion page and comment DTOs into the tracked-item contract", async () => {
    const fetcher = fixtureFetcher({
      "https://api.notion.com/v1/pages/page-1": notionPage("page-1", "Checkout", "In progress"),
      "https://api.notion.com/v1/comments?block_id=page-1&page_size=100": {
        results: [
          {
            id: "comment-1",
            created_time: "2026-01-02T03:04:05Z",
            created_by: { name: "Designer" },
            rich_text: [{ plain_text: "Ready for QA" }]
          }
        ],
        has_more: false,
        next_cursor: null
      }
    });

    await expect(
      new NotionTrackerAdapter(fetcher).fetchTrackedItem({
        connection: notionConnection,
        itemId: "page-1"
      })
    ).resolves.toMatchObject({
      provider: "notion",
      id: "page-1",
      title: "Checkout",
      state: "In progress",
      sprint: "Sprint 12",
      acceptanceCriteria: {
        format: "plain",
        content: "Acceptance Criteria"
      },
      comments: [
        {
          id: "comment-1",
          author: "Designer",
          body: "Ready for QA",
          createdAt: "2026-01-02T03:04:05Z"
        }
      ]
    });
    expect(fetcher).toHaveBeenCalledWith(
      "https://api.notion.com/v1/pages/page-1",
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: "Bearer notion-token",
          "Notion-Version": "2026-03-11"
        })
      })
    );
  });

  it("uses Notion data source pagination for sprint coverage", async () => {
    const fetcher = fixtureFetcher({
      "https://api.notion.com/v1/data_sources/data-source-1/query": [
        {
          results: [notionPage("page-1", "Checkout", "In progress")],
          has_more: true,
          next_cursor: "cursor-1"
        },
        {
          results: [notionPage("page-2", "Profile", "Open")],
          has_more: false,
          next_cursor: null
        }
      ]
    });

    await expect(
      new NotionTrackerAdapter(fetcher).getSprintCoverage({
        connection: notionConnection,
        linkedItemIds: ["page-1"],
        sprintName: "Sprint 12"
      })
    ).resolves.toEqual({
      provider: "notion",
      sprintName: "Sprint 12",
      totalItems: 2,
      linkedItems: 1,
      unlinkedItems: 1,
      coveragePercent: 50
    });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("rejects repeated Notion pagination cursors before another page fetch", async () => {
    const fetcher = fixtureFetcher({
      "https://api.notion.com/v1/data_sources/data-source-1/query": {
        results: [notionPage("page-1", "Checkout", "In progress")],
        has_more: true,
        next_cursor: "cursor-1"
      }
    });

    await expect(
      new NotionTrackerAdapter(fetcher).getSprintCoverage({
        connection: notionConnection,
        linkedItemIds: [],
        sprintName: "Sprint 12"
      })
    ).rejects.toThrow("Notion data source query returned repeated pagination cursor cursor-1.");
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("caps endless Coda row pagination", async () => {
    let page = 0;
    const fetcher = vi.fn(async () => ({
      ok: true,
      status: 200,
      statusText: "OK",
      json: async () => ({
        items: [{ id: "row-1", values: { Sprint: "Sprint 12" } }],
        nextPageToken: `token-${(page += 1)}`
      })
    })) satisfies FetchLike;

    await expect(
      new CodaTrackerAdapter(fetcher).getSprintCoverage({
        connection: codaConnection,
        linkedItemIds: [],
        sprintName: "Sprint 12"
      })
    ).rejects.toThrow(
      `Coda row list exceeded the ${defaultProviderPaginationPageBudget} page provider pagination budget.`
    );
    expect(fetcher).toHaveBeenCalledTimes(defaultProviderPaginationPageBudget);
  });

  it("adds Notion comments through the comments endpoint", async () => {
    const fetcher = fixtureFetcher({
      "https://api.notion.com/v1/comments": { id: "comment-2" }
    });

    await expect(
      new NotionTrackerAdapter(fetcher).addComment({
        connection: notionConnection,
        itemId: "page-1",
        markdownMessage: "Padding is off."
      })
    ).resolves.toBe(true);
    expect(fetcher).toHaveBeenCalledWith(
      "https://api.notion.com/v1/comments",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          parent: { page_id: "page-1" },
          rich_text: [{ text: { content: "Padding is off." } }]
        })
      })
    );
  });

  it("maps Coda row DTOs into the tracked-item contract and paginates coverage", async () => {
    const fetcher = fixtureFetcher({
      "https://coda.io/apis/v1/docs/doc-1/tables/table-1/rows/row-1?useColumnNames=true": {
        id: "row-1",
        browserLink: "https://coda.io/d/doc-1/table-1/row-1",
        values: {
          Name: "Checkout",
          Status: "Open",
          Sprint: "Sprint 12",
          "Acceptance Criteria": "Acceptance Criteria"
        }
      },
      "https://coda.io/apis/v1/docs/doc-1/tables/table-1/rows?limit=100&useColumnNames=true": {
        items: [
          { id: "row-1", values: { Sprint: "Sprint 12" } },
          { id: "row-2", values: { Sprint: "Backlog" } }
        ],
        nextPageToken: "next-1"
      },
      "https://coda.io/apis/v1/docs/doc-1/tables/table-1/rows?limit=100&useColumnNames=true&pageToken=next-1": {
        items: [{ id: "row-3", values: { Sprint: "Sprint 12" } }]
      }
    });
    const adapter = new CodaTrackerAdapter(fetcher);

    await expect(
      adapter.fetchTrackedItem({ connection: codaConnection, itemId: "row-1" })
    ).resolves.toMatchObject({
      provider: "coda",
      id: "row-1",
      title: "Checkout",
      state: "Open",
      sprint: "Sprint 12"
    });
    await expect(
      adapter.getSprintCoverage({
        connection: codaConnection,
        linkedItemIds: ["row-1"],
        sprintName: "Sprint 12"
      })
    ).resolves.toEqual({
      provider: "coda",
      sprintName: "Sprint 12",
      totalItems: 2,
      linkedItems: 1,
      unlinkedItems: 1,
      coveragePercent: 50
    });
  });

  it("maps workspace/docs auth and rate-limit failures into provider HTTP errors", async () => {
    await expect(
      new NotionTrackerAdapter(statusFetcher(401, "Unauthorized")).fetchTrackedItem({
        connection: notionConnection,
        itemId: "page-1"
      })
    ).rejects.toMatchObject({
      kind: "auth",
      provider: "Notion"
    });
    await expect(
      new CodaTrackerAdapter(statusFetcher(429, "Too Many Requests")).fetchTrackedItem({
        connection: codaConnection,
        itemId: "row-1"
      })
    ).rejects.toMatchObject({
      kind: "rate-limit",
      provider: "Coda"
    });
  });

  it("rejects malformed workspace/docs DTOs before mapping", async () => {
    const fetcher = fixtureFetcher({
      "https://api.notion.com/v1/pages/page-1": {
        id: 123,
        properties: {}
      },
      "https://api.notion.com/v1/comments?block_id=page-1&page_size=100": {
        results: []
      }
    });

    await expect(
      new NotionTrackerAdapter(fetcher).fetchTrackedItem({
        connection: notionConnection,
        itemId: "page-1"
      })
    ).rejects.toMatchObject({
      kind: "decode",
      provider: "Notion"
    });
  });
});

const notionConnection: TrackerConnection = {
  provider: "notion",
  profile: {
    repository: "data-source-1",
    token: "notion-token"
  }
};

const codaConnection: TrackerConnection = {
  provider: "coda",
  profile: {
    project: "doc-1",
    repository: "table-1",
    token: "coda-token"
  }
};

const notionPage = (id: string, title: string, status: string) => ({
  id,
  url: `https://notion.so/${id}`,
  properties: {
    Name: { title: [{ plain_text: title }] },
    Status: { select: { name: status } },
    Sprint: { rich_text: [{ plain_text: "Sprint 12" }] },
    "Acceptance Criteria": { rich_text: [{ plain_text: "Acceptance Criteria" }] }
  }
});

const fixtureFetcher = (fixtures: Record<string, unknown | readonly unknown[]>): FetchLike => {
  const counts = new Map<string, number>();
  return vi.fn(async (input: string) => {
    if (!(input in fixtures)) {
      throw new Error(`Missing workspace/docs fixture for ${input}`);
    }
    const fixture = fixtures[input];
    const count = counts.get(input) ?? 0;
    counts.set(input, count + 1);
    const body = Array.isArray(fixture) ? fixture[Math.min(count, fixture.length - 1)] : fixture;

    return {
      ok: true,
      status: 200,
      statusText: "OK",
      json: async () => body
    };
  });
};

const statusFetcher = (status: number, statusText: string): FetchLike =>
  vi.fn(async () => ({
    ok: false,
    status,
    statusText,
    json: async () => ({ message: statusText })
  }));
