import { describe, expect, it, vi } from "vitest";
import type { FetchLike } from "@core/http/FetchLike";
import {
  AsanaTrackerAdapter,
  BasecampTrackerAdapter,
  ClickUpTrackerAdapter,
  HeightTrackerAdapter,
  LinearTrackerAdapter,
  MondayTrackerAdapter,
  ShortcutTrackerAdapter,
  TrelloTrackerAdapter,
  WrikeTrackerAdapter
} from "@modules/task-management";
import type { TrackerConnection } from "@modules/task-management";

describe("deep-native field discovery for task-tool and lightweight providers", () => {
  it("discovers Asana project custom fields and sections", async () => {
    const { fetcher, requests } = fixtureFetcher({
      [asanaCustomFieldSettingsUrl("project-1")]: {
        data: [
          {
            is_important: true,
            custom_field: {
              gid: "cf-ac",
              name: "Acceptance Criteria",
              resource_subtype: "text",
              type: "text"
            }
          },
          {
            custom_field: {
              gid: "cf-status",
              name: "Handoff Status",
              resource_subtype: "enum",
              enum_options: [
                { name: "Design ready", enabled: true },
                { name: "Deprecated", enabled: false }
              ]
            }
          },
          {
            custom_field: {
              gid: "cf-sprint",
              name: "Sprint",
              resource_subtype: "enum"
            }
          }
        ]
      },
      [asanaSectionsUrl("project-1")]: {
        data: [
          { gid: "section-backlog", name: "Backlog" },
          { gid: "section-build", name: "Build" }
        ]
      }
    });

    const discovery = await new AsanaTrackerAdapter(fetcher).discoverNativeFields({
      connection: asanaConnection
    });

    expect(requests).toEqual([
      asanaCustomFieldSettingsUrl("project-1"),
      asanaSectionsUrl("project-1")
    ]);
    expect(discovery).toMatchObject({
      provider: "asana",
      suggestedMappings: {
        acceptanceCriteria: "cf-ac",
        handoffStatus: "cf-status",
        sprint: "cf-sprint"
      }
    });
    expect(discovery.fields).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          custom: true,
          id: "cf-status",
          allowedValues: ["Design ready"],
          name: "Handoff Status",
          type: "enum"
        })
      ])
    );
    expect(discovery.workflowStates).toEqual([
      { id: "section-backlog", name: "Backlog" },
      { id: "section-build", name: "Build" }
    ]);
  });

  it("discovers Linear workflow states and label groups through GraphQL", async () => {
    const fetcher = responseSequence([
      {
        data: {
          workflowStates: {
            nodes: [
              { id: "state-todo", name: "Todo", type: "unstarted", color: "#bec2c8" },
              { id: "state-started", name: "In Progress", type: "started", color: "#f2c94c" }
            ]
          },
          issueLabels: {
            nodes: [
              { id: "label-sprint-12", name: "Sprint 12", group: { id: "label-group-sprint", name: "Sprint" } },
              { id: "label-qa", name: "Visual QA", group: { id: "label-group-qa", name: "QA" } }
            ]
          }
        }
      }
    ]);

    const discovery = await new LinearTrackerAdapter(fetcher).discoverNativeFields({
      connection: linearConnection
    });

    expect(graphQlCall(fetcher, 0).query).toContain("workflowStates");
    expect(graphQlCall(fetcher, 0).query).toContain("issueLabels");
    expect(discovery.suggestedMappings).toEqual({
      handoffStatus: "stateId",
      sprint: "cycleId"
    });
    expect(discovery.fields).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          allowedValues: ["Sprint 12"],
          custom: true,
          id: "labelGroup:label-group-sprint",
          name: "Sprint labels",
          type: "label"
        })
      ])
    );
    expect(discovery.workflowStates).toEqual([
      { category: "unstarted", color: "#bec2c8", id: "state-todo", name: "Todo" },
      { category: "started", color: "#f2c94c", id: "state-started", name: "In Progress" }
    ]);
  });

  it("discovers monday board columns, status labels, and groups", async () => {
    const fetcher = responseSequence([
      {
        data: {
          boards: [
            {
              columns: [
                { id: "long_text", title: "Acceptance Criteria", type: "long_text" },
                { id: "status", title: "Handoff Status", type: "status", settings_str: mondayStatusSettings },
                { id: "link", title: "Staging URL", type: "link" }
              ],
              groups: [
                { id: "topics", title: "Sprint 12" },
                { id: "done", title: "Done" }
              ]
            }
          ]
        }
      }
    ]);

    const discovery = await new MondayTrackerAdapter(fetcher).discoverNativeFields({
      connection: mondayConnection
    });

    expect(graphQlCall(fetcher, 0).query).toContain("columns");
    expect(graphQlCall(fetcher, 0).query).toContain("groups");
    expect(graphQlCall(fetcher, 0).variables).toEqual({ boardId: "board-1" });
    expect(discovery.suggestedMappings).toEqual({
      acceptanceCriteria: "long_text",
      handoffStatus: "status",
      stagingUrl: "link"
    });
    expect(discovery.fields).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          allowedValues: ["Blocked", "Design ready"],
          custom: true,
          id: "status",
          name: "Handoff Status",
          type: "status"
        })
      ])
    );
    expect(discovery.workflowStates).toEqual([
      { category: "status", color: "#e2445c", id: "status:0", name: "Blocked" },
      { category: "status", color: "#00c875", id: "status:1", name: "Design ready" },
      { category: "group", id: "topics", name: "Sprint 12" },
      { category: "group", id: "done", name: "Done" }
    ]);
  });

  it("discovers Trello board custom fields, labels, and lists", async () => {
    const { fetcher, requests } = fixtureFetcher({
      [trelloUrl("boards/board-1/customFields")]: [
        { id: "cf-ac", name: "Acceptance Criteria", type: "text" },
        {
          id: "cf-status",
          name: "Handoff Status",
          type: "list",
          options: [{ id: "opt-ready", value: { text: "Design ready" } }]
        }
      ],
      [trelloUrl("boards/board-1/labels", { limit: "1000" })]: [
        { id: "label-sprint", name: "Sprint 12", color: "green" }
      ],
      [trelloUrl("boards/board-1/lists", { filter: "open" })]: [
        { id: "list-todo", name: "To Do", closed: false },
        { id: "list-done", name: "Done", closed: false }
      ]
    });

    const discovery = await new TrelloTrackerAdapter(fetcher).discoverNativeFields({
      connection: trelloConnection
    });

    expect(requests).toEqual([
      trelloUrl("boards/board-1/customFields"),
      trelloUrl("boards/board-1/labels", { limit: "1000" }),
      trelloUrl("boards/board-1/lists", { filter: "open" })
    ]);
    expect(discovery.suggestedMappings).toEqual({
      acceptanceCriteria: "cf-ac",
      handoffStatus: "cf-status",
      sprint: "idLabels"
    });
    expect(discovery.fields).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          allowedValues: ["Design ready"],
          custom: true,
          id: "cf-status",
          type: "list"
        }),
        expect.objectContaining({
          allowedValues: ["Sprint 12"],
          custom: false,
          id: "idLabels",
          name: "Sprint labels"
        })
      ])
    );
    expect(discovery.workflowStates).toEqual([
      { category: "list", id: "list-todo", name: "To Do" },
      { category: "list", id: "list-done", name: "Done" }
    ]);
  });

  it("discovers ClickUp list custom fields and statuses", async () => {
    const { fetcher, requests } = fixtureFetcher({
      "https://api.clickup.com/api/v2/list/list-12/field": {
        fields: [
          { id: "cf-ac", name: "Acceptance Criteria", type: "text" },
          {
            id: "cf-status",
            name: "Handoff Status",
            type: "drop_down",
            type_config: { options: [{ name: "Design ready" }, { name: "Blocked" }] }
          }
        ]
      },
      "https://api.clickup.com/api/v2/list/list-12": {
        id: "list-12",
        name: "Sprint 12",
        statuses: [
          { status: "to do", type: "open", color: "#87909e" },
          { status: "in progress", type: "custom", color: "#f9d900" },
          { status: "complete", type: "done", color: "#6bc950" }
        ]
      }
    });

    const discovery = await new ClickUpTrackerAdapter(fetcher).discoverNativeFields({
      connection: clickUpConnection
    });

    expect(requests).toEqual([
      "https://api.clickup.com/api/v2/list/list-12/field",
      "https://api.clickup.com/api/v2/list/list-12"
    ]);
    expect(discovery.suggestedMappings).toEqual({
      acceptanceCriteria: "cf-ac",
      handoffStatus: "cf-status",
      sprint: "list.id"
    });
    expect(discovery.fields).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          allowedValues: ["Design ready", "Blocked"],
          custom: true,
          id: "cf-status",
          type: "drop_down"
        })
      ])
    );
    expect(discovery.workflowStates).toEqual([
      { category: "open", color: "#87909e", name: "to do" },
      { category: "custom", color: "#f9d900", name: "in progress" },
      { category: "done", color: "#6bc950", name: "complete" }
    ]);
  });

  it("reports Basecamp's native to-do fields without pretending custom metadata exists", async () => {
    const fetcher = vi.fn<FetchLike>(async () => {
      throw new Error("Basecamp field discovery should not require a metadata request.");
    });

    const discovery = await new BasecampTrackerAdapter(fetcher).discoverNativeFields({
      connection: basecampConnection
    });

    expect(fetcher).not.toHaveBeenCalled();
    expect(discovery).toEqual({
      provider: "basecamp",
      fields: [
        { custom: false, id: "title", name: "Title", type: "string" },
        { custom: false, id: "description", name: "Description / Acceptance Criteria", type: "html" },
        { custom: false, id: "completed", name: "Completed", type: "boolean" },
        { custom: false, id: "parent.title", name: "To-do list / Sprint", type: "string" }
      ],
      suggestedMappings: {
        acceptanceCriteria: "description",
        sprint: "parent.title"
      },
      workflowStates: [
        { category: "open", name: "active" },
        { category: "done", name: "completed" }
      ]
    });
  });

  it("discovers Wrike custom fields and built-in workflow status metadata", async () => {
    const { fetcher, requests } = fixtureFetcher({
      "https://www.wrike.com/api/v4/customfields": {
        data: [
          { id: "cf-ac", title: "Acceptance Criteria", type: "Text", sharedIds: ["folder-1"] },
          {
            id: "cf-status",
            title: "Handoff Status",
            type: "DropDown",
            settings: { values: ["Design ready", "Needs QA"] }
          },
          { id: "cf-sprint", title: "Sprint", type: "Text" }
        ]
      }
    });

    const discovery = await new WrikeTrackerAdapter(fetcher).discoverNativeFields({
      connection: wrikeConnection
    });

    expect(requests).toEqual(["https://www.wrike.com/api/v4/customfields"]);
    expect(discovery).toMatchObject({
      provider: "wrike",
      suggestedMappings: {
        acceptanceCriteria: "cf-ac",
        handoffStatus: "cf-status",
        sprint: "cf-sprint"
      }
    });
    expect(discovery.fields).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          allowedValues: ["Design ready", "Needs QA"],
          custom: true,
          id: "cf-status",
          name: "Handoff Status",
          type: "DropDown"
        }),
        expect.objectContaining({ custom: false, id: "status", name: "Status" })
      ])
    );
    expect(discovery.workflowStates).toEqual([
      { category: "built-in", name: "Active" },
      { category: "built-in", name: "Completed" },
      { category: "built-in", name: "Deferred" },
      { category: "built-in", name: "Cancelled" }
    ]);
  });

  it("discovers Shortcut workflows and labels", async () => {
    const { fetcher, requests } = fixtureFetcher({
      "https://api.app.shortcut.com/api/v3/workflows": [
        {
          id: 1,
          name: "Product workflow",
          states: [
            { id: 10, name: "To Do", type: "Unstarted", color: "#cccccc" },
            { id: 11, name: "Started", type: "Started", color: "#f9d900" }
          ]
        }
      ],
      "https://api.app.shortcut.com/api/v3/labels": [
        { id: 101, name: "Sprint 12" },
        { id: 102, name: "Visual QA" }
      ]
    });

    const discovery = await new ShortcutTrackerAdapter(fetcher).discoverNativeFields({
      connection: shortcutConnection
    });

    expect(requests).toEqual([
      "https://api.app.shortcut.com/api/v3/workflows",
      "https://api.app.shortcut.com/api/v3/labels"
    ]);
    expect(discovery.suggestedMappings).toEqual({
      acceptanceCriteria: "description",
      handoffStatus: "workflow_state_id",
      sprint: "iteration_id"
    });
    expect(discovery.fields).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          allowedValues: ["Sprint 12", "Visual QA"],
          custom: false,
          id: "label_ids",
          name: "Labels",
          type: "label[]"
        })
      ])
    );
    expect(discovery.workflowStates).toEqual([
      { category: "Unstarted", color: "#cccccc", id: "10", name: "To Do" },
      { category: "Started", color: "#f9d900", id: "11", name: "Started" }
    ]);
  });

  it("reports Height task attributes as static partial discovery", async () => {
    const fetcher = vi.fn<FetchLike>(async () => {
      throw new Error("Height field discovery should not require a metadata request.");
    });

    const discovery = await new HeightTrackerAdapter(fetcher).discoverNativeFields({
      connection: heightConnection
    });

    expect(fetcher).not.toHaveBeenCalled();
    expect(discovery).toEqual({
      provider: "height",
      fields: [
        { custom: false, id: "name", name: "Name", type: "string" },
        { custom: false, id: "description", name: "Description / Acceptance Criteria", type: "plain" },
        { custom: false, id: "status", name: "Handoff Status", type: "string" },
        { custom: false, id: "lists", name: "Lists / Sprint", type: "list[]" },
        { custom: false, id: "url", name: "Task URL", type: "url" }
      ],
      suggestedMappings: {
        acceptanceCriteria: "description",
        handoffStatus: "status",
        sprint: "lists"
      },
      workflowStates: []
    });
  });
});

const asanaConnection: TrackerConnection = {
  provider: "asana",
  profile: {
    project: "project-1",
    token: "asana-token"
  }
};

const linearConnection: TrackerConnection = {
  provider: "linear",
  profile: {
    token: "linear-token"
  }
};

const mondayConnection: TrackerConnection = {
  provider: "monday",
  profile: {
    project: "board-1",
    token: "monday-token"
  }
};

const trelloConnection: TrackerConnection = {
  provider: "trello",
  profile: {
    project: "list-12",
    token: "trello-token",
    username: "trello-key",
    workspace: "board-1"
  }
};

const clickUpConnection: TrackerConnection = {
  provider: "clickup",
  profile: {
    project: "list-12",
    token: "clickup-token"
  }
};

const wrikeConnection: TrackerConnection = {
  provider: "wrike",
  profile: {
    project: "folder-1",
    token: "wrike-token"
  }
};

const basecampConnection: TrackerConnection = {
  provider: "basecamp",
  profile: {
    project: "todo-list-1",
    token: "basecamp-token",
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

const asanaCustomFieldOptFields = [
  "custom_field.gid",
  "custom_field.name",
  "custom_field.resource_subtype",
  "custom_field.type",
  "custom_field.enum_options.name",
  "custom_field.enum_options.enabled",
  "custom_field.is_formula_field",
  "custom_field.id_prefix",
  "is_important"
].join(",");

const mondayStatusSettings = JSON.stringify({
  labels: {
    "0": "Blocked",
    "1": "Design ready"
  },
  labels_colors: {
    "0": { color: "#e2445c" },
    "1": { color: "#00c875" }
  }
});

const asanaCustomFieldSettingsUrl = (projectGid: string): string =>
  `https://app.asana.com/api/1.0/projects/${projectGid}/custom_field_settings?${new URLSearchParams({
    limit: "100",
    opt_fields: asanaCustomFieldOptFields
  }).toString()}`;

const asanaSectionsUrl = (projectGid: string): string =>
  `https://app.asana.com/api/1.0/projects/${projectGid}/sections?${new URLSearchParams({
    limit: "100",
    opt_fields: "gid,name"
  }).toString()}`;

const trelloUrl = (path: string, query: Record<string, string> = {}): string => {
  const params = new URLSearchParams(query);
  params.set("key", "trello-key");
  params.set("token", "trello-token");

  return `https://api.trello.com/1/${path}?${params.toString()}`;
};

const fixtureFetcher = (
  fixtures: Record<string, unknown>
): { readonly fetcher: FetchLike; readonly requests: readonly string[] } => {
  const requests: string[] = [];
  const fetcher = vi.fn(async (input: string) => {
    requests.push(input);
    if (!(input in fixtures)) {
      throw new Error(`Missing task-tool discovery fixture for ${input}`);
    }

    return {
      ok: true,
      status: 200,
      statusText: "OK",
      json: async () => fixtures[input]
    };
  });

  return { fetcher, requests };
};

const responseSequence = (responses: readonly unknown[]): FetchLike => {
  let index = 0;
  return vi.fn(async () => {
    const response = responses[index];
    index += 1;
    return {
      ok: true,
      status: 200,
      statusText: "OK",
      json: async () => response
    };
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
