import { describe, expect, it, vi } from "vitest";
import type { FetchLike } from "@core/http/FetchLike";
import {
  AzureDevOpsTrackerAdapter,
  DiscoverNativeFieldsHandler,
  DiscoverNativeFieldsQuery,
  JiraCloudTrackerAdapter,
  JiraDataCenterTrackerAdapter,
  StaticTaskProviderRegistry,
  suggestNativeFieldMappingsWithFallbacks,
  type NativeFieldDiscovery
} from "@modules/task-management";
import { InMemoryTaskWriter, MockSourceControlReader, MockTaskReader } from "@modules/task-management";

describe("deep-native field discovery", () => {
  it("discovers Azure DevOps fields and work-item states from native WIT APIs", async () => {
    const { fetcher, requests } = fixtureFetcher({
      "https://dev.azure.com/org/project/_apis/wit/fields?$expand=extensionFields&api-version=7.1": {
        value: [
          {
            name: "Title",
            referenceName: "System.Title",
            type: "string",
            usage: "workItem"
          },
          {
            name: "State",
            referenceName: "System.State",
            type: "string",
            usage: "workItem"
          },
          {
            name: "Acceptance Criteria",
            referenceName: "Microsoft.VSTS.Common.AcceptanceCriteria",
            type: "html",
            usage: "workItem"
          },
          {
            name: "Design Spec",
            referenceName: "Custom.DesignSpec",
            type: "html",
            usage: "workItem"
          },
          {
            name: "Handoff Status",
            referenceName: "Custom.HandoffStatus",
            type: "string",
            usage: "workItem"
          },
          {
            name: "Iteration Path",
            referenceName: "System.IterationPath",
            type: "treePath",
            usage: "workItem"
          }
        ]
      },
      "https://dev.azure.com/org/project/_apis/wit/workitemtypes/User%20Story/states?api-version=7.1": {
        value: [
          { name: "New", color: "b2b2b2", category: "Proposed" },
          { name: "Active", color: "007acc", category: "InProgress" },
          { name: "Closed", color: "339933", category: "Completed" }
        ]
      }
    });

    const discovery = await new AzureDevOpsTrackerAdapter(fetcher).discoverNativeFields({
      connection: {
        provider: "azure-devops",
        organization: "org",
        project: "project",
        pat: "pat"
      },
      workItemType: "User Story"
    });

    expect(requests).toEqual([
      "https://dev.azure.com/org/project/_apis/wit/fields?$expand=extensionFields&api-version=7.1",
      "https://dev.azure.com/org/project/_apis/wit/workitemtypes/User%20Story/states?api-version=7.1"
    ]);
    expect(discovery).toMatchObject({
      provider: "azure-devops",
      suggestedMappings: {
        acceptanceCriteria: "Microsoft.VSTS.Common.AcceptanceCriteria",
        designSpec: "Custom.DesignSpec",
        handoffStatus: "Custom.HandoffStatus",
        sprint: "System.IterationPath"
      }
    });
    expect(discovery.fields).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "Custom.DesignSpec",
          custom: true,
          name: "Design Spec",
          type: "html"
        })
      ])
    );
    expect(discovery.workflowStates).toEqual(
      expect.arrayContaining([
        { category: "InProgress", color: "007acc", name: "Active" }
      ])
    );
  });

  it("discovers Jira Cloud fields, create metadata, and transition states", async () => {
    const { fetcher, requests } = fixtureFetcher({
      "https://figops.atlassian.net/rest/api/3/field": [
        {
          id: "summary",
          key: "summary",
          name: "Summary",
          custom: false,
          schema: { type: "string" }
        },
        {
          id: "customfield_10010",
          key: "customfield_10010",
          name: "Acceptance Criteria",
          custom: true,
          schema: { type: "string", custom: "com.atlassian.jira.plugin.system.customfieldtypes:textarea" }
        },
        {
          id: "customfield_10011",
          key: "customfield_10011",
          name: "Handoff Status",
          custom: true,
          schema: { type: "option" }
        },
        {
          id: "customfield_10012",
          key: "customfield_10012",
          name: "Design Spec",
          custom: true,
          schema: { type: "string" }
        },
        {
          id: "customfield_10020",
          key: "customfield_10020",
          name: "Sprint",
          custom: true,
          schema: { type: "array", items: "json" }
        }
      ],
      "https://figops.atlassian.net/rest/api/3/issue/createmeta/WEB/issuetypes/10001": {
        fields: {
          customfield_10010: { required: true },
          customfield_10011: {
            allowedValues: [{ id: "1", value: "Design ready" }]
          }
        }
      },
      "https://figops.atlassian.net/rest/api/3/issue/WEB-42/transitions": {
        transitions: [
          {
            id: "21",
            name: "Start progress",
            to: {
              name: "In Progress",
              statusCategory: { key: "indeterminate" }
            }
          },
          {
            id: "31",
            name: "Done",
            to: {
              name: "Done",
              statusCategory: { key: "done" }
            }
          }
        ]
      }
    });

    const discovery = await new JiraCloudTrackerAdapter(fetcher).discoverNativeFields({
      connection: {
        provider: "jira-cloud",
        siteUrl: "https://figops.atlassian.net",
        email: "designer@example.test",
        apiToken: "token"
      },
      issueTypeId: "10001",
      projectKey: "WEB",
      sampleItemId: "WEB-42"
    });

    expect(requests).toEqual([
      "https://figops.atlassian.net/rest/api/3/field",
      "https://figops.atlassian.net/rest/api/3/issue/createmeta/WEB/issuetypes/10001",
      "https://figops.atlassian.net/rest/api/3/issue/WEB-42/transitions"
    ]);
    expect(discovery.suggestedMappings).toEqual({
      acceptanceCriteria: "customfield_10010",
      designSpec: "customfield_10012",
      handoffStatus: "customfield_10011",
      sprint: "customfield_10020"
    });
    expect(discovery.fields).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          allowedValues: ["Design ready"],
          id: "customfield_10011",
          required: false,
          type: "option"
        }),
        expect.objectContaining({
          id: "customfield_10010",
          required: true
        })
      ])
    );
    expect(discovery.workflowStates).toEqual([
      { category: "indeterminate", id: "21", name: "In Progress" },
      { category: "done", id: "31", name: "Done" }
    ]);
  });

  it("discovers Jira Data Center fields through the v2 REST shape", async () => {
    const { fetcher, requests } = fixtureFetcher({
      "https://jira.company.test/rest/api/2/field": [
        {
          id: "customfield_7",
          key: "customfield_7",
          name: "Acceptance Criteria",
          custom: true,
          schema: { type: "string" }
        }
      ],
      "https://jira.company.test/rest/api/2/issue/WEB-9/transitions": {
        transitions: [
          {
            id: "3",
            name: "Resolve",
            to: {
              name: "Resolved",
              statusCategory: { key: "done" }
            }
          }
        ]
      }
    });

    await expect(
      new JiraDataCenterTrackerAdapter(fetcher).discoverNativeFields({
        connection: {
          provider: "jira-data-center",
          baseUrl: "https://jira.company.test",
          token: "token"
        },
        sampleItemId: "WEB-9"
      })
    ).resolves.toMatchObject({
      provider: "jira-data-center",
      suggestedMappings: {
        acceptanceCriteria: "customfield_7"
      },
      workflowStates: [{ category: "done", id: "3", name: "Resolved" }]
    });
    expect(requests).toEqual([
      "https://jira.company.test/rest/api/2/field",
      "https://jira.company.test/rest/api/2/issue/WEB-9/transitions"
    ]);
  });

  it("routes native field discovery through the application registry port", async () => {
    const expected: NativeFieldDiscovery = {
      fields: [{ custom: false, id: "System.State", name: "State", type: "string" }],
      provider: "azure-devops",
      suggestedMappings: { handoffStatus: "System.State" },
      workflowStates: [{ category: "InProgress", name: "Active" }]
    };
    const fieldDiscovery = {
      discoverNativeFields: vi.fn(async () => expected)
    };
    const registry = new StaticTaskProviderRegistry({
      "azure-devops": {
        fieldDiscovery,
        reader: new MockTaskReader(),
        sourceControl: new MockSourceControlReader(),
        writer: new InMemoryTaskWriter()
      }
    });
    const handler = new DiscoverNativeFieldsHandler(
      {
        resolve: async () => ({
          provider: "azure-devops",
          organization: "org",
          project: "project",
          pat: "pat"
        }),
        resolveSourceControl: async () => ({ provider: "none" })
      },
      registry
    );

    await expect(
      handler.handle(new DiscoverNativeFieldsQuery(undefined, { workItemType: "User Story" }))
    ).resolves.toEqual(expected);
    expect(fieldDiscovery.discoverNativeFields).toHaveBeenCalledWith(
      expect.objectContaining({
        workItemType: "User Story",
        connection: expect.objectContaining({ provider: "azure-devops" })
      })
    );
  });

  it("supports provider-specific mapping fallbacks in the domain helper", () => {
    expect(
      suggestNativeFieldMappingsWithFallbacks(
        [
          { custom: false, id: "description", name: "Description", type: "markdown" },
          { custom: false, id: "milestone", name: "Milestone", type: "enum" },
          { custom: false, id: "labels", name: "Labels", type: "label[]" }
        ],
        {
          acceptanceCriteria: ["description"],
          handoffStatus: ["labels"],
          sprint: ["milestone"]
        }
      )
    ).toEqual({
      acceptanceCriteria: "description",
      handoffStatus: "labels",
      sprint: "milestone"
    });
  });
});

const fixtureFetcher = (
  fixtures: Record<string, unknown>
): { readonly fetcher: FetchLike; readonly requests: readonly string[] } => {
  const requests: string[] = [];
  const fetcher = vi.fn(async (input: string) => {
    requests.push(input);
    if (!(input in fixtures)) {
      throw new Error(`Missing deep-native fixture for ${input}`);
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
