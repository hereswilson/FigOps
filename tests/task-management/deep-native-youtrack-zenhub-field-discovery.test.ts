import { describe, expect, it, vi } from "vitest";
import type { FetchLike, FetchResponseLike } from "@core/http/FetchLike";
import type { TrackerConnection } from "@modules/task-management/Domain/TrackerConnection";
import { YouTrackTrackerAdapter } from "@modules/task-management/Infrastructure/YouTrackTrackerAdapter";
import { ZenhubTrackerAdapter } from "@modules/task-management/Infrastructure/ZenhubTrackerAdapter";

describe("deep-native YouTrack and Zenhub field discovery", () => {
  it("discovers YouTrack project custom fields, allowed values, and workflow states", async () => {
    const { fetcher, requests } = fixtureFetcher({
      [`https://figops.youtrack.cloud/api/admin/projects/WEB/customFields?fields=${encodedYouTrackProjectFieldFields}&%24top=100&%24skip=0`]:
        [
          {
            id: "92-ac",
            canBeEmpty: false,
            isPublic: true,
            field: {
              id: "58-ac",
              name: "Acceptance Criteria",
              fieldType: { id: "text", presentation: "text" }
            }
          },
          {
            id: "92-state",
            canBeEmpty: false,
            isPublic: true,
            field: {
              id: "58-state",
              name: "State",
              fieldType: { id: "state[1]", presentation: "state[1]" }
            },
            bundle: {
              values: [
                { id: "69-open", name: "Open", color: "808080" },
                { id: "69-active", name: "In Progress", color: "007acc" },
                { id: "69-done", name: "Done", archived: false, color: "339933" },
                { id: "69-old", name: "Archived", archived: true }
              ]
            }
          },
          {
            id: "92-handoff",
            canBeEmpty: true,
            field: {
              id: "58-handoff",
              name: "Handoff Status",
              fieldType: { id: "enum[1]", presentation: "enum[1]" }
            },
            bundle: {
              values: [
                { id: "70-ready", name: "Ready for dev" },
                { id: "70-qa", name: "Ready for QA" }
              ]
            }
          },
          {
            id: "92-sprint",
            canBeEmpty: true,
            field: {
              id: "58-sprint",
              name: "Sprint",
              fieldType: { id: "ownedField[1]", presentation: "ownedField[1]" }
            }
          }
        ]
    });

    const discovery = await new YouTrackTrackerAdapter(fetcher).discoverNativeFields({
      connection: {
        provider: "youtrack-cloud",
        profile: {
          baseUrl: "https://figops.youtrack.cloud",
          token: "perm:test-token"
        }
      },
      projectKey: "WEB"
    });

    expect(requests).toEqual([
      `https://figops.youtrack.cloud/api/admin/projects/WEB/customFields?fields=${encodedYouTrackProjectFieldFields}&%24top=100&%24skip=0`
    ]);
    expect(discovery.suggestedMappings).toEqual({
      acceptanceCriteria: "Acceptance Criteria",
      handoffStatus: "Handoff Status",
      sprint: "Sprint"
    });
    expect(discovery.fields).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          custom: true,
          id: "Acceptance Criteria",
          name: "Acceptance Criteria",
          required: true,
          type: "text"
        }),
        expect.objectContaining({
          allowedValues: ["Ready for dev", "Ready for QA"],
          custom: true,
          id: "Handoff Status",
          required: false,
          type: "enum[1]"
        })
      ])
    );
    expect(discovery.workflowStates).toEqual([
      { color: "808080", id: "69-open", name: "Open" },
      { color: "007acc", id: "69-active", name: "In Progress" },
      { color: "339933", id: "69-done", name: "Done" }
    ]);
  });

  it("discovers YouTrack Server global custom fields when a project is not configured", async () => {
    const { fetcher, requests } = fixtureFetcher({
      [`https://youtrack.company.test/api/admin/customFieldSettings/customFields?fields=${encodedYouTrackGlobalFieldFields}&%24top=100&%24skip=0`]:
        [
          {
            id: "58-ac",
            name: "Acceptance Criteria",
            fieldType: { id: "string", presentation: "string" },
            isUpdateable: false
          },
          {
            id: "58-design",
            name: "Design Spec",
            localizedName: "Design Specification",
            fieldType: { id: "text", presentation: "text" },
            isUpdateable: true
          }
        ]
    });

    await expect(
      new YouTrackTrackerAdapter(fetcher).discoverNativeFields({
        connection: {
          provider: "youtrack-server",
          profile: {
            baseUrl: "https://youtrack.company.test",
            token: "perm:server-token"
          }
        }
      })
    ).resolves.toMatchObject({
      fields: [
        {
          custom: true,
          id: "Acceptance Criteria",
          name: "Acceptance Criteria",
          readOnly: true,
          type: "string"
        },
        {
          custom: true,
          id: "Design Spec",
          name: "Design Specification",
          readOnly: false,
          type: "text"
        }
      ],
      provider: "youtrack-server",
      suggestedMappings: {
        acceptanceCriteria: "Acceptance Criteria",
        designSpec: "Design Spec"
      },
      workflowStates: []
    });
    expect(requests).toEqual([
      `https://youtrack.company.test/api/admin/customFieldSettings/customFields?fields=${encodedYouTrackGlobalFieldFields}&%24top=100&%24skip=0`
    ]);
  });

  it("discovers Zenhub pipelines and assignable issue types through native GraphQL metadata", async () => {
    const fetcher = responseSequence([
      {
        data: {
          workspace: {
            pipelinesConnection: {
              nodes: [
                { id: "pipe-backlog", name: "Product Backlog" },
                { id: "pipe-progress", name: "In Progress" },
                { id: "pipe-review", name: "Review/QA" },
                { id: "pipe-done", name: "Done" }
              ]
            }
          },
          repositoryByGhId: {
            assignableIssueTypes: {
              nodes: [
                { id: "type-issue", name: "Issue" },
                { id: "type-epic", name: "Epic" },
                { id: "type-initiative", name: "Initiative" }
              ]
            }
          }
        }
      }
    ]);

    const discovery = await new ZenhubTrackerAdapter(fetcher).discoverNativeFields({
      connection: zenhubConnection
    });

    expect(graphQlCall(fetcher, 0).variables).toEqual({
      repositoryGhId: 123456,
      workspaceId: "workspace-1"
    });
    expect(graphQlCall(fetcher, 0).query).toContain("pipelinesConnection");
    expect(graphQlCall(fetcher, 0).query).toContain("assignableIssueTypes");
    expect(discovery).toMatchObject({
      provider: "zenhub",
      suggestedMappings: {
        acceptanceCriteria: "body",
        handoffStatus: "pipeline",
        sprint: "sprints"
      }
    });
    expect(discovery.fields).toEqual(
      expect.arrayContaining([
        {
          custom: false,
          id: "body",
          name: "Issue body",
          type: "markdown"
        },
        {
          allowedValues: ["Product Backlog", "In Progress", "Review/QA", "Done"],
          custom: false,
          id: "pipeline",
          name: "Pipeline",
          type: "workflow"
        },
        {
          allowedValues: ["Issue", "Epic", "Initiative"],
          custom: false,
          id: "issueType",
          name: "Issue Type",
          type: "enum"
        }
      ])
    );
    expect(discovery.workflowStates).toEqual([
      { id: "pipe-backlog", name: "Product Backlog" },
      { id: "pipe-progress", name: "In Progress" },
      { id: "pipe-review", name: "Review/QA" },
      { id: "pipe-done", name: "Done" }
    ]);
  });
});

const youTrackProjectFieldFields =
  "id,canBeEmpty,isPublic,field(id,name,localizedName,fieldType(id,presentation)),bundle(values(id,name,archived,color))";
const youTrackGlobalFieldFields =
  "id,name,localizedName,fieldType(id,presentation),isUpdateable";

const encodedYouTrackProjectFieldFields = encodeURIComponent(youTrackProjectFieldFields);
const encodedYouTrackGlobalFieldFields = encodeURIComponent(youTrackGlobalFieldFields);

const zenhubConnection: TrackerConnection = {
  provider: "zenhub",
  profile: {
    repository: "123456",
    token: "zenhub_contract",
    workspace: "workspace-1"
  }
};

const fixtureFetcher = (
  fixtures: Record<string, unknown>
): { readonly fetcher: FetchLike; readonly requests: readonly string[] } => {
  const requests: string[] = [];
  const fetcher = vi.fn(async (input: string) => {
    requests.push(input);
    if (!(input in fixtures)) {
      throw new Error(`Missing deep-native fixture for ${input}`);
    }

    return ok(fixtures[input]);
  });

  return { fetcher, requests };
};

type FixtureResponse = unknown;

const responseSequence = (responses: readonly FixtureResponse[]): FetchLike => {
  let index = 0;
  return vi.fn(async () => {
    const response = responses[Math.min(index, responses.length - 1)];
    index += 1;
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
