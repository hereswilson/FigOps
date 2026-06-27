import { describe, expect, it, vi } from "vitest";
import type { FetchLike } from "@core/http/FetchLike";
import {
  AsanaTrackerAdapter,
  ClickUpTrackerAdapter,
  LinearTrackerAdapter,
  MondayTrackerAdapter,
  TrelloTrackerAdapter
} from "@modules/task-management";

describe("task management issue trackers", () => {
  it("maps Linear issues, comments, and cycle coverage through GraphQL", async () => {
    const issueQueryVariables: Record<string, unknown>[] = [];
    const sprintCoverageVariables: Record<string, unknown>[] = [];
    const commentMutationVariables: Record<string, unknown>[] = [];
    const fetcher = vi.fn<FetchLike>(async (_input, init) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as {
        query?: string;
        variables?: Record<string, unknown>;
      };

      if (body.query?.includes("query FigOpsLinearIssue")) {
        issueQueryVariables.push(body.variables ?? {});
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({
            data: {
              issue: {
                id: "linear-issue-uuid",
                identifier: "LIN-123",
                title: "Design checkout form",
                description: "Acceptance Criteria\n- Submit button is primary",
                url: "https://linear.app/figops/issue/LIN-123/design-checkout-form",
                state: { name: "In Progress" },
                cycle: { name: "Sprint 12" },
                comments: {
                  nodes: [
                    {
                      id: "comment-1",
                      body: "Looks ready for handoff.",
                      createdAt: "2026-01-04T05:06:07Z",
                      user: { name: "Product Manager" }
                    }
                  ]
                }
              }
            }
          })
        };
      }

      if (body.query?.includes("query FigOpsLinearSprintCoverage")) {
        sprintCoverageVariables.push(body.variables ?? {});
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({
            data: {
              issues: {
                nodes: [
                  { id: "linear-issue-uuid", identifier: "LIN-123" },
                  { id: "linear-issue-uuid-2", identifier: "LIN-124" }
                ],
                pageInfo: {
                  hasNextPage: false,
                  endCursor: null
                }
              }
            }
          })
        };
      }

      if (body.query?.includes("mutation FigOpsLinearComment")) {
        commentMutationVariables.push(body.variables ?? {});
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({
            data: {
              commentCreate: {
                success: true
              }
            }
          })
        };
      }

      throw new Error(`Unexpected Linear GraphQL query ${body.query ?? ""}`);
    });
    const connection = {
      provider: "linear" as const,
      profile: {
        token: "lin_api_key"
      }
    };
    const adapter = new LinearTrackerAdapter(fetcher);

    await expect(
      adapter.fetchTrackedItem({ itemId: "LIN-123", connection })
    ).resolves.toMatchObject({
      provider: "linear",
      id: "linear-issue-uuid",
      key: "LIN-123",
      title: "Design checkout form",
      state: "In Progress",
      description: "Acceptance Criteria\n- Submit button is primary",
      acceptanceCriteria: {
        format: "markdown",
        content: "Acceptance Criteria\n- Submit button is primary"
      },
      sprint: "Sprint 12",
      comments: [
        {
          id: "comment-1",
          author: "Product Manager",
          body: "Looks ready for handoff.",
          createdAt: "2026-01-04T05:06:07Z"
        }
      ],
      links: ["https://linear.app/figops/issue/LIN-123/design-checkout-form"],
      capabilities: expect.objectContaining({
        canWriteComments: true,
        canPushDesignSpec: true,
        canPushHandoffStatus: true
      })
    });

    await expect(
      adapter.getSprintCoverage({
        sprintName: "Sprint 12",
        linkedItemIds: ["LIN-123"],
        connection
      })
    ).resolves.toEqual({
      provider: "linear",
      sprintName: "Sprint 12",
      totalItems: 2,
      linkedItems: 1,
      unlinkedItems: 1,
      coveragePercent: 50
    });

    await expect(
      adapter.addComment({
        itemId: "LIN-123",
        markdownMessage: "Visual QA mismatch logged.",
        connection
      })
    ).resolves.toBe(true);
    expect(fetcher).toHaveBeenCalledWith(
      "https://api.linear.app/graphql",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          Authorization: "Bearer lin_api_key",
          "Content-Type": "application/json"
        })
      })
    );
    expect(issueQueryVariables).toEqual([{ id: "LIN-123" }]);
    expect(sprintCoverageVariables).toEqual([{ cycleName: "Sprint 12", after: null }]);
    expect(commentMutationVariables).toEqual([
      {
        issueId: "LIN-123",
        body: "Visual QA mismatch logged."
      }
    ]);
  });

  it("maps Asana tasks, stories, and project section coverage through REST", async () => {
    const createdStoryBodies: unknown[] = [];
    const fetcher = vi.fn<FetchLike>(async (input, init) => {
      const url = String(input);
      if (url.startsWith("https://app.asana.com/api/1.0/tasks/1201?")) {
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({
            data: {
              gid: "1201",
              name: "Design checkout form",
              notes: "Acceptance Criteria\n- Submit button is primary",
              html_notes: "<body>Acceptance Criteria<br>- Submit button is primary</body>",
              completed: false,
              permalink_url: "https://app.asana.com/0/42/1201",
              memberships: [
                {
                  project: { name: "Checkout" },
                  section: { name: "Sprint 12" }
                }
              ],
              assignee: { name: "Designer" }
            }
          })
        };
      }

      if (url.startsWith("https://app.asana.com/api/1.0/tasks/1201/stories")) {
        if (init?.method === "POST") {
          createdStoryBodies.push(JSON.parse(String(init.body)));
          return {
            ok: true,
            status: 201,
            statusText: "Created",
            json: async () => ({
              data: {
                gid: "story-new"
              }
            })
          };
        }

        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({
            data: [
              {
                gid: "story-1",
                type: "comment",
                text: "Looks ready for handoff.",
                created_at: "2026-01-04T05:06:07.000Z",
                created_by: { name: "Product Manager" }
              },
              {
                gid: "story-system",
                type: "system",
                text: "Task assigned."
              }
            ],
            next_page: null
          })
        };
      }

      if (url.includes("/projects/project-42/tasks?")) {
        const parsed = new URL(url);
        if (parsed.searchParams.get("offset") === "page-2") {
          return {
            ok: true,
            status: 200,
            statusText: "OK",
            json: async () => ({
              data: [
                {
                  gid: "1203",
                  completed: false,
                  memberships: [{ section: { name: "Backlog" } }]
                }
              ],
              next_page: null
            })
          };
        }

        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({
            data: [
              {
                gid: "1201",
                completed: false,
                memberships: [{ section: { name: "Sprint 12" } }]
              },
              {
                gid: "1202",
                completed: false,
                memberships: [{ section: { name: "Sprint 12" } }]
              }
            ],
            next_page: {
              offset: "page-2"
            }
          })
        };
      }

      throw new Error(`Unexpected Asana URL ${url}`);
    });
    const connection = {
      provider: "asana" as const,
      profile: {
        project: "project-42",
        token: "asana-token"
      }
    };
    const adapter = new AsanaTrackerAdapter(fetcher);

    await expect(adapter.fetchTrackedItem({ itemId: "1201", connection })).resolves.toMatchObject({
      provider: "asana",
      id: "1201",
      key: "1201",
      title: "Design checkout form",
      state: "Open",
      description: "Acceptance Criteria\n- Submit button is primary",
      acceptanceCriteria: {
        format: "html",
        content: "<body>Acceptance Criteria<br>- Submit button is primary</body>"
      },
      sprint: "Sprint 12",
      comments: [
        {
          id: "story-1",
          author: "Product Manager",
          body: "Looks ready for handoff.",
          createdAt: "2026-01-04T05:06:07.000Z"
        }
      ],
      links: ["https://app.asana.com/0/42/1201"],
      capabilities: expect.objectContaining({
        canWriteComments: true,
        canPushDesignSpec: true,
        canPushHandoffStatus: true
      })
    });

    await expect(
      adapter.getSprintCoverage({
        sprintName: "Sprint 12",
        linkedItemIds: ["1201"],
        connection
      })
    ).resolves.toEqual({
      provider: "asana",
      sprintName: "Sprint 12",
      totalItems: 2,
      linkedItems: 1,
      unlinkedItems: 1,
      coveragePercent: 50
    });

    await expect(
      adapter.addComment({
        itemId: "1201",
        markdownMessage: "Visual QA mismatch logged.",
        connection
      })
    ).resolves.toBe(true);
    expect(fetcher).toHaveBeenCalledWith(
      expect.stringContaining("https://app.asana.com/api/1.0/tasks/1201?"),
      expect.objectContaining({
        headers: expect.objectContaining({
          Accept: "application/json",
          Authorization: "Bearer asana-token"
        })
      })
    );
    expect(fetcher).toHaveBeenCalledWith(
      expect.stringContaining("offset=page-2"),
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: "Bearer asana-token"
        })
      })
    );
    expect(createdStoryBodies).toEqual([{ data: { text: "Visual QA mismatch logged." } }]);
  });

  it("maps monday items, updates, group coverage, and update writes through GraphQL", async () => {
    const graphqlCalls: { readonly query?: string; readonly variables?: Record<string, unknown> }[] =
      [];
    const fetcher = vi.fn<FetchLike>(async (_input, init) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as {
        query?: string;
        variables?: Record<string, unknown>;
      };
      graphqlCalls.push(body);

      if (body.query?.includes("query FigOpsMondayItem")) {
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({
            data: {
              items: [
                {
                  id: "987654321",
                  name: "Design checkout form",
                  state: "active",
                  url: "https://figops.monday.com/boards/123/pulses/987654321",
                  group: { title: "Sprint 12" },
                  column_values: [
                    { id: "status", text: "In Progress", type: "status" },
                    {
                      id: "acceptance_criteria",
                      text: "Acceptance Criteria\n- Submit button is primary",
                      type: "long_text"
                    }
                  ],
                  updates: [
                    {
                      id: "update-1",
                      text_body: "Looks ready for handoff.",
                      created_at: "2026-01-04T05:06:07Z",
                      creator: { name: "Product Manager" }
                    }
                  ]
                }
              ]
            }
          })
        };
      }

      if (body.query?.includes("query FigOpsMondaySprintCoverage")) {
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({
            data: {
              boards: [
                {
                  items_page: {
                    cursor: "cursor-2",
                    items: [
                      { id: "987654321", group: { title: "Sprint 12" } },
                      { id: "987654322", group: { title: "Sprint 12" } }
                    ]
                  }
                }
              ]
            }
          })
        };
      }

      if (body.query?.includes("query FigOpsMondayNextItemsPage")) {
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({
            data: {
              next_items_page: {
                cursor: null,
                items: [{ id: "987654323", group: { title: "Backlog" } }]
              }
            }
          })
        };
      }

      if (body.query?.includes("mutation FigOpsMondayCreateUpdate")) {
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({
            data: {
              create_update: { id: "update-new" }
            }
          })
        };
      }

      throw new Error(`Unexpected monday query ${body.query ?? ""}`);
    });
    const connection = {
      provider: "monday" as const,
      profile: {
        project: "123",
        token: "monday-token",
        apiVersion: "2026-04"
      }
    };
    const adapter = new MondayTrackerAdapter(fetcher);

    await expect(
      adapter.fetchTrackedItem({ itemId: "987654321", connection })
    ).resolves.toMatchObject({
      provider: "monday",
      id: "987654321",
      key: "987654321",
      title: "Design checkout form",
      state: "In Progress",
      acceptanceCriteria: {
        format: "plain",
        content: "Acceptance Criteria\n- Submit button is primary"
      },
      sprint: "Sprint 12",
      comments: [
        {
          id: "update-1",
          author: "Product Manager",
          body: "Looks ready for handoff.",
          createdAt: "2026-01-04T05:06:07Z"
        }
      ],
      capabilities: expect.objectContaining({
        canWriteComments: true,
        canPushDesignSpec: true,
        canPushHandoffStatus: true
      })
    });

    await expect(
      adapter.getSprintCoverage({
        sprintName: "Sprint 12",
        linkedItemIds: ["987654321"],
        connection
      })
    ).resolves.toEqual({
      provider: "monday",
      sprintName: "Sprint 12",
      totalItems: 2,
      linkedItems: 1,
      unlinkedItems: 1,
      coveragePercent: 50
    });

    await expect(
      adapter.addComment({
        itemId: "987654321",
        markdownMessage: "Visual QA mismatch logged.",
        connection
      })
    ).resolves.toBe(true);
    expect(fetcher).toHaveBeenCalledWith(
      "https://api.monday.com/v2",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          Authorization: "monday-token",
          "API-Version": "2026-04",
          "Content-Type": "application/json"
        })
      })
    );
    expect(graphqlCalls.map((call) => call.variables)).toEqual([
      { itemId: "987654321" },
      { boardId: "123" },
      { cursor: "cursor-2" },
      { itemId: "987654321", body: "Visual QA mismatch logged." }
    ]);
  });

  it("maps Trello cards, comment actions, list coverage, and comment writes", async () => {
    const postedComments: unknown[] = [];
    const fetcher = vi.fn<FetchLike>(async (input, init) => {
      const url = String(input);
      if (url.startsWith("https://api.trello.com/1/cards/card-1?")) {
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({
            id: "card-1",
            shortLink: "abc123",
            name: "Design checkout form",
            desc: "Acceptance Criteria\n- Submit button is primary",
            closed: false,
            url: "https://trello.com/c/abc123/design-checkout-form",
            labels: [{ name: "Sprint 12" }]
          })
        };
      }

      if (url.startsWith("https://api.trello.com/1/cards/card-1/actions?")) {
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => [
            {
              id: "action-1",
              type: "commentCard",
              date: "2026-01-04T05:06:07Z",
              data: { text: "Looks ready for handoff." },
              memberCreator: { fullName: "Product Manager" }
            }
          ]
        };
      }

      if (url.startsWith("https://api.trello.com/1/lists/list-1/cards?")) {
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => [
            { id: "card-1", closed: false },
            { id: "card-2", closed: false },
            { id: "card-closed", closed: true }
          ]
        };
      }

      if (url.startsWith("https://api.trello.com/1/cards/card-1/actions/comments?")) {
        postedComments.push(JSON.parse(String(init?.body ?? "{}")));
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({ id: "action-new" })
        };
      }

      throw new Error(`Unexpected Trello URL ${url}`);
    });
    const connection = {
      provider: "trello" as const,
      profile: {
        username: "trello-key",
        token: "trello-token",
        project: "list-1"
      }
    };
    const adapter = new TrelloTrackerAdapter(fetcher);

    await expect(adapter.fetchTrackedItem({ itemId: "card-1", connection })).resolves.toMatchObject({
      provider: "trello",
      id: "card-1",
      key: "abc123",
      title: "Design checkout form",
      state: "Open",
      acceptanceCriteria: {
        format: "plain",
        content: "Acceptance Criteria\n- Submit button is primary"
      },
      sprint: "Sprint 12",
      comments: [{ id: "action-1", author: "Product Manager" }],
      links: ["https://trello.com/c/abc123/design-checkout-form"]
    });

    await expect(
      adapter.getSprintCoverage({
        sprintName: "Sprint 12",
        linkedItemIds: ["card-1"],
        connection
      })
    ).resolves.toEqual({
      provider: "trello",
      sprintName: "Sprint 12",
      totalItems: 2,
      linkedItems: 1,
      unlinkedItems: 1,
      coveragePercent: 50
    });

    await expect(
      adapter.addComment({
        itemId: "card-1",
        markdownMessage: "Visual QA mismatch logged.",
        connection
      })
    ).resolves.toBe(true);
    expect(String(fetcher.mock.calls[0]?.[0])).toContain("key=trello-key");
    expect(String(fetcher.mock.calls[0]?.[0])).toContain("token=trello-token");
    expect(postedComments).toEqual([{ text: "Visual QA mismatch logged." }]);
  });

  it("maps ClickUp tasks, comments, list coverage, and comment writes", async () => {
    const postedComments: unknown[] = [];
    const fetcher = vi.fn<FetchLike>(async (input, init) => {
      const url = String(input);
      if (url.startsWith("https://api.clickup.com/api/v2/task/task-1?")) {
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({
            id: "task-1",
            custom_id: "CU-1",
            name: "Design checkout form",
            markdown_description: "Acceptance Criteria\n- Submit button is primary",
            text_content: "Acceptance Criteria\n- Submit button is primary",
            url: "https://app.clickup.com/t/task-1",
            status: { status: "in progress" },
            list: { id: "list-1", name: "Sprint 12" }
          })
        };
      }

      if (url.startsWith("https://api.clickup.com/api/v2/task/task-1/comment")) {
        if (init?.method === "POST") {
          postedComments.push(JSON.parse(String(init.body)));
          return {
            ok: true,
            status: 200,
            statusText: "OK",
            json: async () => ({ id: "comment-new" })
          };
        }

        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({
            comments: [
              {
                id: "comment-1",
                comment_text: "Looks ready for handoff.",
                date: "1767243967000",
                user: { username: "Product Manager" }
              }
            ]
          })
        };
      }

      if (url.startsWith("https://api.clickup.com/api/v2/list/list-1/task?")) {
        const parsed = new URL(url);
        const page = parsed.searchParams.get("page");
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({
            tasks:
              page === "0"
                ? [
                    { id: "task-1", archived: false },
                    { id: "task-2", archived: false }
                  ]
                : []
          })
        };
      }

      throw new Error(`Unexpected ClickUp URL ${url}`);
    });
    const connection = {
      provider: "clickup" as const,
      profile: {
        token: "clickup-token",
        project: "list-1"
      }
    };
    const adapter = new ClickUpTrackerAdapter(fetcher);

    await expect(adapter.fetchTrackedItem({ itemId: "task-1", connection })).resolves.toMatchObject({
      provider: "clickup",
      id: "task-1",
      key: "CU-1",
      title: "Design checkout form",
      state: "in progress",
      acceptanceCriteria: {
        format: "markdown",
        content: "Acceptance Criteria\n- Submit button is primary"
      },
      sprint: "Sprint 12",
      comments: [
        {
          id: "comment-1",
          author: "Product Manager",
          body: "Looks ready for handoff."
        }
      ],
      links: ["https://app.clickup.com/t/task-1"]
    });

    await expect(
      adapter.getSprintCoverage({
        sprintName: "Sprint 12",
        linkedItemIds: ["task-1"],
        connection
      })
    ).resolves.toEqual({
      provider: "clickup",
      sprintName: "Sprint 12",
      totalItems: 2,
      linkedItems: 1,
      unlinkedItems: 1,
      coveragePercent: 50
    });

    await expect(
      adapter.addComment({
        itemId: "task-1",
        markdownMessage: "Visual QA mismatch logged.",
        connection
      })
    ).resolves.toBe(true);
    expect(fetcher).toHaveBeenCalledWith(
      expect.stringContaining("https://api.clickup.com/api/v2/task/task-1?"),
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: "clickup-token"
        })
      })
    );
    expect(postedComments).toEqual([
      {
        comment_text: "Visual QA mismatch logged.",
        notify_all: false
      }
    ]);
  });

});
