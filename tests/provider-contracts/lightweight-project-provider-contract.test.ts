import { describe, expect, it, vi } from "vitest";
import type { FetchLike, FetchResponseLike } from "@core/http/FetchLike";
import type { TrackerConnection } from "@modules/task-management/Domain/TrackerConnection";
import {
  BasecampTrackerAdapter,
  HeightTrackerAdapter,
  ShortcutTrackerAdapter,
  WrikeTrackerAdapter
} from "@modules/task-management/Infrastructure/LightweightProjectTrackerAdapters";

describe("lightweight/project provider adapter contracts", () => {
  it("maps Wrike task DTOs into the tracked-item contract", async () => {
    const fetcher = fixtureFetcher({
      [wrikeTaskUrl("WRK-1")]: {
        kind: "tasks",
        data: [
          {
            id: "WRK-1",
            title: "Design checkout",
            status: "Active",
            description: "<p>Acceptance Criteria</p>",
            permalink: "https://www.wrike.com/open.htm?id=1",
            customFields: [
              { id: "sprint", value: "Sprint 12" },
              { id: "acceptance", value: "Checkout must validate cards." }
            ]
          }
        ]
      }
    });

    await expect(
      new WrikeTrackerAdapter(fetcher).fetchTrackedItem({
        connection: wrikeConnection,
        itemId: "WRK-1"
      })
    ).resolves.toEqual(
      expect.objectContaining({
        acceptanceCriteria: {
          content: "Checkout must validate cards.",
          format: "plain"
        },
        comments: [],
        description: "<p>Acceptance Criteria</p>",
        id: "WRK-1",
        key: "WRK-1",
        links: ["https://www.wrike.com/open.htm?id=1"],
        provider: "wrike",
        sprint: "Sprint 12",
        state: "Active",
        title: "Design checkout"
      })
    );
    expect(fetcher).toHaveBeenCalledWith(
      wrikeTaskUrl("WRK-1"),
      expect.objectContaining({
        headers: expect.objectContaining({
          Accept: "application/json",
          Authorization: "Bearer wrike-token"
        })
      })
    );
  });

  it("uses Wrike folder task pagination to calculate sprint coverage", async () => {
    const fetcher = fixtureFetcher({
      [wrikeFolderTasksUrl()]: {
        kind: "tasks",
        data: [{ id: "WRK-1" }, { id: "WRK-2" }],
        nextPageToken: "cursor-2"
      },
      [wrikeFolderTasksUrl("cursor-2")]: {
        kind: "tasks",
        data: [{ id: "WRK-3" }]
      }
    });

    await expect(
      new WrikeTrackerAdapter(fetcher).getSprintCoverage({
        connection: wrikeConnection,
        linkedItemIds: ["WRK-1", "WRK-3"],
        sprintName: "Sprint 12"
      })
    ).resolves.toEqual({
      coveragePercent: 67,
      linkedItems: 2,
      provider: "wrike",
      sprintName: "Sprint 12",
      totalItems: 3,
      unlinkedItems: 1
    });
  });

  it("maps Basecamp to-dos and comments into the tracked-item contract", async () => {
    const fetcher = fixtureFetcher({
      "https://3.basecampapi.com/123456/todos/555.json": basecampTodo(),
      "https://3.basecampapi.com/123456/recordings/555/comments.json": [
        {
          id: 777,
          content: "<div>Ready for QA</div>",
          created_at: "2026-01-02T05:00:00.000Z",
          creator: { name: "Designer" }
        }
      ]
    });

    await expect(
      new BasecampTrackerAdapter(fetcher).fetchTrackedItem({
        connection: basecampConnection,
        itemId: "555"
      })
    ).resolves.toEqual(
      expect.objectContaining({
        acceptanceCriteria: {
          content: "<p>Acceptance Criteria</p>",
          format: "html"
        },
        comments: [
          {
            author: "Designer",
            body: "<div>Ready for QA</div>",
            createdAt: "2026-01-02T05:00:00.000Z",
            id: "777"
          }
        ],
        id: "555",
        key: "555",
        provider: "basecamp",
        sprint: "Launch tasks",
        state: "active",
        title: "Design checkout"
      })
    );
  });

  it("adds Basecamp comments through the recording comments endpoint", async () => {
    const fetcher = fixtureFetcher({
      "https://3.basecampapi.com/123456/recordings/555/comments.json": {
        id: 778
      }
    });

    await expect(
      new BasecampTrackerAdapter(fetcher).addComment({
        connection: basecampConnection,
        itemId: "555",
        markdownMessage: "Padding is off by 8px."
      })
    ).resolves.toBe(true);
    expect(fetcher).toHaveBeenCalledWith(
      "https://3.basecampapi.com/123456/recordings/555/comments.json",
      expect.objectContaining({
        body: JSON.stringify({ content: "Padding is off by 8px." }),
        headers: expect.objectContaining({
          "Content-Type": "application/json"
        }),
        method: "POST"
      })
    );
  });

  it("calculates Basecamp coverage from a configured to-do list", async () => {
    const fetcher = fixtureFetcher({
      "https://3.basecampapi.com/123456/todolists/999/todos.json": [
        { id: 555, completed: false },
        { id: 556, completed: true },
        { id: 557, completed: false }
      ]
    });

    await expect(
      new BasecampTrackerAdapter(fetcher).getSprintCoverage({
        connection: basecampConnection,
        linkedItemIds: ["555", "557"],
        sprintName: "Sprint 12"
      })
    ).resolves.toEqual({
      coveragePercent: 100,
      linkedItems: 2,
      provider: "basecamp",
      sprintName: "Sprint 12",
      totalItems: 2,
      unlinkedItems: 0
    });
  });

  it("maps Shortcut stories and comments into the tracked-item contract", async () => {
    const fetcher = fixtureFetcher({
      "https://api.app.shortcut.com/api/v3/stories/42": shortcutStory(),
      "https://api.app.shortcut.com/api/v3/stories/42/comments": [
        {
          id: 1001,
          text: "Ready for QA",
          created_at: "2026-01-02T05:00:00Z",
          author_id: "member-1"
        }
      ]
    });

    await expect(
      new ShortcutTrackerAdapter(fetcher).fetchTrackedItem({
        connection: shortcutConnection,
        itemId: "42"
      })
    ).resolves.toEqual(
      expect.objectContaining({
        acceptanceCriteria: {
          content: "Acceptance Criteria",
          format: "markdown"
        },
        comments: [
          {
            author: "member-1",
            body: "Ready for QA",
            createdAt: "2026-01-02T05:00:00Z",
            id: "1001"
          }
        ],
        id: "42",
        key: "42",
        links: ["https://app.shortcut.com/figops/story/42"],
        provider: "shortcut",
        sprint: "Sprint 12",
        state: "Started",
        title: "Design checkout"
      })
    );
  });

  it("searches Shortcut stories for coverage and writes story comments", async () => {
    const fetcher = fixtureFetcher({
      "https://api.app.shortcut.com/api/v3/stories/search": [
        { id: 42, archived: false },
        { id: 43, archived: false },
        { id: 44, archived: true }
      ],
      "https://api.app.shortcut.com/api/v3/stories/42/comments": {
        id: 1002
      }
    });
    const adapter = new ShortcutTrackerAdapter(fetcher);

    await expect(
      adapter.getSprintCoverage({
        connection: shortcutConnection,
        linkedItemIds: ["42"],
        sprintName: "Sprint 12"
      })
    ).resolves.toEqual({
      coveragePercent: 50,
      linkedItems: 1,
      provider: "shortcut",
      sprintName: "Sprint 12",
      totalItems: 2,
      unlinkedItems: 1
    });
    expect(JSON.parse(fetchBody(fetcher, 0))).toEqual({
      includes_description: false,
      label_name: "Sprint 12",
      project_id: 321
    });

    await expect(
      adapter.addComment({
        connection: shortcutConnection,
        itemId: "42",
        markdownMessage: "Padding is off by 8px."
      })
    ).resolves.toBe(true);
    expect(JSON.parse(fetchBody(fetcher, 1))).toEqual({ text: "Padding is off by 8px." });
  });

  it("maps Height tasks and activity comments into the tracked-item contract", async () => {
    const fetcher = fixtureFetcher({
      "https://api.height.app/tasks/T-42?include=Lists%2CStatus": heightTask(),
      "https://api.height.app/activities?taskId=T-42": {
        list: [
          {
            id: "activity-1",
            type: "comment",
            message: "Ready for QA",
            createdAt: "2026-01-02T05:00:00.000Z",
            createdUserId: "user-1"
          }
        ]
      }
    });

    await expect(
      new HeightTrackerAdapter(fetcher).fetchTrackedItem({
        connection: heightConnection,
        itemId: "T-42"
      })
    ).resolves.toEqual(
      expect.objectContaining({
        acceptanceCriteria: {
          content: "Acceptance Criteria",
          format: "plain"
        },
        comments: [
          {
            author: "user-1",
            body: "Ready for QA",
            createdAt: "2026-01-02T05:00:00.000Z",
            id: "activity-1"
          }
        ],
        id: "task-42",
        key: "T-42",
        links: ["https://height.app/task/T-42"],
        provider: "height",
        sprint: "Sprint 12",
        state: "inProgress",
        title: "Design checkout"
      })
    );
  });

  it("searches Height tasks for coverage and writes activity comments", async () => {
    const filters = encodeURIComponent(
      JSON.stringify({
        completed: { values: [false] },
        listId: { values: ["list-12"] }
      })
    );
    const fetcher = fixtureFetcher({
      [`https://api.height.app/tasks?filters=${filters}`]: {
        list: [
          { id: "task-42", index: 42, completed: false },
          { id: "task-43", index: 43, completed: false },
          { id: "task-44", index: 44, completed: true }
        ]
      },
      "https://api.height.app/activities": {
        id: "activity-2"
      }
    });
    const adapter = new HeightTrackerAdapter(fetcher);

    await expect(
      adapter.getSprintCoverage({
        connection: heightConnection,
        linkedItemIds: ["T-42", "task-43"],
        sprintName: "Sprint 12"
      })
    ).resolves.toEqual({
      coveragePercent: 100,
      linkedItems: 2,
      provider: "height",
      sprintName: "Sprint 12",
      totalItems: 2,
      unlinkedItems: 0
    });

    await expect(
      adapter.addComment({
        connection: heightConnection,
        itemId: "task-42",
        markdownMessage: "Padding is off by 8px."
      })
    ).resolves.toBe(true);
    expect(JSON.parse(fetchBody(fetcher, 1))).toEqual({
      message: "Padding is off by 8px.",
      taskId: "task-42",
      type: "comment"
    });
  });

  it.each([
    ["Wrike", () => new WrikeTrackerAdapter(statusFetcher(401, "Unauthorized")), wrikeConnection],
    ["Basecamp", () => new BasecampTrackerAdapter(statusFetcher(429, "Too Many Requests")), basecampConnection],
    ["Shortcut", () => new ShortcutTrackerAdapter(statusFetcher(401, "Unauthorized")), shortcutConnection],
    ["Height", () => new HeightTrackerAdapter(statusFetcher(429, "Too Many Requests")), heightConnection]
  ])("maps %s auth/rate-limit responses into provider HTTP errors", async (name, factory, connection) => {
    await expect(
      factory().fetchTrackedItem({
        connection,
        itemId: name === "Basecamp" ? "555" : "42"
      })
    ).rejects.toMatchObject({
      name: "ProviderHttpError"
    });
  });

  it.each([
    [
      "Wrike",
      () => new WrikeTrackerAdapter(fixtureFetcher({ [wrikeTaskUrl("WRK-1")]: { data: [{ id: 1 }] } })),
      wrikeConnection,
      "WRK-1"
    ],
    [
      "Basecamp",
      () => new BasecampTrackerAdapter(fixtureFetcher({ "https://3.basecampapi.com/123456/todos/555.json": { id: "bad" } })),
      basecampConnection,
      "555"
    ],
    [
      "Shortcut",
      () =>
        new ShortcutTrackerAdapter(
          fixtureFetcher({
            "https://api.app.shortcut.com/api/v3/stories/42": { id: "bad" },
            "https://api.app.shortcut.com/api/v3/stories/42/comments": []
          })
        ),
      shortcutConnection,
      "42"
    ],
    [
      "Height",
      () =>
        new HeightTrackerAdapter(
          fixtureFetcher({
            "https://api.height.app/tasks/42?include=Lists%2CStatus": { id: 42 },
            "https://api.height.app/activities?taskId=42": { list: [] }
          })
        ),
      heightConnection,
      "42"
    ]
  ])("rejects malformed %s DTOs before domain mapping", async (_name, factory, connection, itemId) => {
    await expect(factory().fetchTrackedItem({ connection, itemId })).rejects.toMatchObject({
      kind: "decode",
      name: "ProviderHttpError"
    });
  });

  it("reports provider not-found results clearly", async () => {
    await expect(
      new WrikeTrackerAdapter(fixtureFetcher({ [wrikeTaskUrl("WRK-404")]: { data: [] } })).fetchTrackedItem({
        connection: wrikeConnection,
        itemId: "WRK-404"
      })
    ).rejects.toThrow("Wrike task WRK-404 was not found.");
    await expect(
      new BasecampTrackerAdapter(statusFetcher(404, "Not Found")).fetchTrackedItem({
        connection: basecampConnection,
        itemId: "555"
      })
    ).rejects.toMatchObject({ kind: "not-found", provider: "Basecamp" });
  });

  it("rejects unsafe lightweight provider base URLs before dispatching provider requests", async () => {
    const fetcher = fixedFetcher({});

    await expect(
      new WrikeTrackerAdapter(fetcher).fetchTrackedItem({
        connection: {
          provider: "wrike",
          profile: { baseUrl: "http://www.wrike.com/api/v4", project: "folder-12" }
        },
        itemId: "WRK-1"
      })
    ).rejects.toThrow("Wrike base URL is not trusted");
    await expect(
      new BasecampTrackerAdapter(fetcher).fetchTrackedItem({
        connection: {
          provider: "basecamp",
          profile: { baseUrl: "http://3.basecampapi.com", project: "999", workspace: "123456" }
        },
        itemId: "555"
      })
    ).rejects.toThrow("Basecamp base URL is not trusted");
    await expect(
      new ShortcutTrackerAdapter(fetcher).fetchTrackedItem({
        connection: {
          provider: "shortcut",
          profile: { baseUrl: "file:///C:/Users/Wilson/shortcut-token.txt" }
        },
        itemId: "42"
      })
    ).rejects.toThrow("Shortcut base URL is not trusted");
    await expect(
      new HeightTrackerAdapter(fetcher).fetchTrackedItem({
        connection: {
          provider: "height",
          profile: { baseUrl: "https://token:secret@api.height.app", project: "list-12" }
        },
        itemId: "T-42"
      })
    ).rejects.toThrow("Height base URL is not trusted");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("filters unsafe Wrike links and caps oversized provider text", async () => {
    const fetcher = fixtureFetcher({
      [wrikeTaskUrl("WRK-1")]: {
        data: [
          {
            id: "WRK-1",
            title: "A".repeat(8_000),
            status: "B".repeat(8_000),
            description: "C".repeat(30_000),
            permalink: "javascript:alert(1)",
            customFields: [
              { id: "sprint", value: "D".repeat(8_000) },
              { id: "acceptance", value: "E".repeat(30_000) }
            ]
          }
        ]
      }
    });

    const item = await new WrikeTrackerAdapter(fetcher).fetchTrackedItem({
      connection: wrikeConnection,
      itemId: "WRK-1"
    });

    expect(item.links).toEqual([]);
    expect(item.title.length).toBeLessThanOrEqual(512);
    expect(item.state.length).toBeLessThanOrEqual(512);
    expect(item.sprint?.length).toBeLessThanOrEqual(512);
    expect(item.description?.length).toBeLessThanOrEqual(20_000);
    expect(item.acceptanceCriteria?.content.length).toBeLessThanOrEqual(20_000);
    expect(item.title).toContain("[truncated]");
    expect(item.description).toContain("[truncated]");
  });

  it("caps runaway Wrike cursor pagination", async () => {
    const fetcher = fixedFetcher({
      data: [{ id: "WRK-1" }],
      nextPageToken: "same"
    });

    await expect(
      new WrikeTrackerAdapter(fetcher).getSprintCoverage({
        connection: wrikeConnection,
        linkedItemIds: [],
        sprintName: "Sprint 12"
      })
    ).rejects.toThrow(/provider pagination budget|repeated pagination cursor/);
  });
});

const wrikeConnection: TrackerConnection = {
  provider: "wrike",
  profile: {
    project: "folder-12",
    token: "wrike-token"
  },
  fieldMappings: {
    acceptanceCriteria: "acceptance",
    sprint: "sprint"
  }
};

const basecampConnection: TrackerConnection = {
  provider: "basecamp",
  profile: {
    project: "999",
    token: "basecamp-token",
    username: "FigOps Test (figops@example.invalid)",
    workspace: "123456"
  }
};

const shortcutConnection: TrackerConnection = {
  provider: "shortcut",
  profile: {
    project: "321",
    token: "shortcut-token"
  }
};

const heightConnection: TrackerConnection = {
  provider: "height",
  profile: {
    project: "list-12",
    token: "height-token"
  }
};

const wrikeFields = encodeURIComponent(JSON.stringify(["description", "customFields", "metadata"]));
const wrikeCoverageFields = encodeURIComponent(JSON.stringify(["customFields"]));

const wrikeTaskUrl = (taskId: string): string =>
  `https://www.wrike.com/api/v4/tasks/${taskId}?fields=${wrikeFields}`;

const wrikeFolderTasksUrl = (nextPageToken?: string): string =>
  `https://www.wrike.com/api/v4/folders/folder-12/tasks?descendants=true&pageSize=1000&fields=${wrikeCoverageFields}${nextPageToken ? `&nextPageToken=${nextPageToken}` : ""}`;

const basecampTodo = () => ({
  id: 555,
  status: "active",
  title: "Design checkout",
  app_url: "https://3.basecamp.com/123456/buckets/1/todos/555",
  comments_count: 1,
  comments_url: "https://3.basecampapi.com/123456/recordings/555/comments.json",
  parent: { title: "Launch tasks" },
  description: "<p>Acceptance Criteria</p>",
  completed: false,
  content: "Design checkout"
});

const shortcutStory = () => ({
  id: 42,
  name: "Design checkout",
  description: "Acceptance Criteria",
  app_url: "https://app.shortcut.com/figops/story/42",
  archived: false,
  completed: false,
  workflow_state_id: 7,
  workflow_state: { name: "Started" },
  labels: [{ name: "Sprint 12" }]
});

const heightTask = () => ({
  id: "task-42",
  model: "task",
  index: 42,
  listIds: ["list-12"],
  name: "Design checkout",
  description: "Acceptance Criteria",
  status: "inProgress",
  completed: false,
  url: "https://height.app/task/T-42",
  lists: [{ id: "list-12", name: "Sprint 12" }]
});

const fetchBody = (fetcher: FetchLike, index: number): string => {
  const body = vi.mocked(fetcher).mock.calls[index]?.[1]?.body;
  expect(typeof body).toBe("string");
  return body as string;
};

const fixtureFetcher = (fixtures: Record<string, unknown>): FetchLike =>
  vi.fn(async (input: string) => {
    if (!(input in fixtures)) {
      throw new Error(`Missing lightweight provider fixture for ${input}`);
    }

    return ok(fixtures[input]);
  });

const fixedFetcher = (fixture: unknown): FetchLike => vi.fn(async () => ok(fixture));

const statusFetcher = (status: number, statusText: string): FetchLike =>
  vi.fn(async () => ({
    ok: false,
    status,
    statusText,
    json: async () => ({ message: statusText })
  }));

const ok = (json: unknown): FetchResponseLike => ({
  ok: true,
  status: 200,
  statusText: "OK",
  json: async () => json
});
