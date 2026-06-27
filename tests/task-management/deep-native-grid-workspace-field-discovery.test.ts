import { describe, expect, it, vi } from "vitest";
import type { FetchLike } from "@core/http/FetchLike";
import { platformProviderCatalog } from "@core/platform/TrackerProviderKind";
import type { TrackerConnection } from "@modules/task-management/Domain/TrackerConnection";
import {
  AirtableTrackerAdapter,
  MicrosoftPlannerTrackerAdapter,
  MicrosoftProjectTrackerAdapter,
  SmartsheetTrackerAdapter
} from "@modules/task-management/Infrastructure/GridTrackerAdapters";
import {
  CodaTrackerAdapter,
  NotionTrackerAdapter
} from "@modules/task-management/Infrastructure/WorkspaceDocsTrackerAdapters";

describe("deep-native grid/workspace field discovery", () => {
  it("discovers Microsoft Planner task fields and bucket workflow metadata", async () => {
    const { fetcher, requests } = fixtureFetcher({
      [graphUrl("planner/plans/plan-1/buckets")]: {
        value: [
          { id: "bucket-backlog", name: "Backlog" },
          { id: "bucket-ready", name: "Ready for design" },
          { id: "bucket-done", name: "Done" }
        ]
      }
    });

    const discovery = await new MicrosoftPlannerTrackerAdapter(fetcher).discoverNativeFields({
      connection: plannerConnection
    });

    expect(requests).toEqual([graphUrl("planner/plans/plan-1/buckets")]);
    expect(discovery).toMatchObject({
      provider: "microsoft-planner",
      suggestedMappings: {
        acceptanceCriteria: "description",
        handoffStatus: "percentComplete",
        sprint: "bucketId",
        stagingUrl: "references"
      }
    });
    expect(discovery.fields).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ custom: false, id: "title", name: "Title", type: "string" }),
        expect.objectContaining({
          allowedValues: ["Backlog", "Ready for design", "Done"],
          custom: false,
          id: "bucketId",
          name: "Bucket",
          type: "plannerBucket"
        }),
        expect.objectContaining({
          allowedValues: ["Not Started", "In Progress", "Completed"],
          custom: false,
          id: "percentComplete",
          name: "Percent Complete",
          type: "number"
        })
      ])
    );
    expect(discovery.workflowStates).toEqual([
      { category: "bucket", id: "bucket-backlog", name: "Backlog" },
      { category: "bucket", id: "bucket-ready", name: "Ready for design" },
      { category: "bucket", id: "bucket-done", name: "Done" }
    ]);
  });

  it("discovers Microsoft Project Dataverse attributes and option workflow metadata", async () => {
    const { fetcher, requests } = fixtureFetcher({
      [projectUrl("EntityDefinitions(LogicalName='msdyn_projecttask')/Attributes", {
        $select:
          "LogicalName,SchemaName,DisplayName,AttributeType,IsCustomAttribute,IsValidForUpdate,RequiredLevel",
        $expand: "OptionSet($select=Options)"
      })]: {
        value: [
          dataverseAttribute("msdyn_subject", "Subject", "String", false, true),
          dataverseAttribute("msdyn_description", "Description", "Memo", false, true),
          dataverseAttribute("msdyn_sprintname", "Sprint", "String", true, true),
          dataverseAttribute("msdyn_figopshandoffstatus", "Handoff Status", "Picklist", true, true, [
            { Value: 1, Label: { UserLocalizedLabel: { Label: "Design ready" } } },
            { Value: 2, Label: { UserLocalizedLabel: { Label: "QA blocked" } } }
          ]),
          dataverseAttribute("statuscode", "Status Reason", "Status", false, true, [
            { Value: 1, Label: { UserLocalizedLabel: { Label: "Not Started" } } },
            { Value: 2, Label: { UserLocalizedLabel: { Label: "In Progress" } } },
            { Value: 3, Label: { UserLocalizedLabel: { Label: "Completed" } } }
          ])
        ]
      }
    });

    const discovery = await new MicrosoftProjectTrackerAdapter(fetcher).discoverNativeFields({
      connection: projectConnection
    });

    expect(requests).toEqual([
      projectUrl("EntityDefinitions(LogicalName='msdyn_projecttask')/Attributes", {
        $select:
          "LogicalName,SchemaName,DisplayName,AttributeType,IsCustomAttribute,IsValidForUpdate,RequiredLevel",
        $expand: "OptionSet($select=Options)"
      })
    ]);
    expect(discovery.suggestedMappings).toEqual({
      acceptanceCriteria: "msdyn_description",
      handoffStatus: "msdyn_figopshandoffstatus",
      sprint: "msdyn_sprintname"
    });
    expect(discovery.fields).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          allowedValues: ["Design ready", "QA blocked"],
          custom: true,
          id: "msdyn_figopshandoffstatus",
          name: "Handoff Status",
          readOnly: false,
          type: "Picklist"
        })
      ])
    );
    expect(discovery.workflowStates).toEqual([
      { category: "Status", id: "1", name: "Not Started" },
      { category: "Status", id: "2", name: "In Progress" },
      { category: "Status", id: "3", name: "Completed" }
    ]);
  });

  it("discovers Airtable table schema and select-field workflow metadata", async () => {
    const { fetcher, requests } = fixtureFetcher({
      "https://api.airtable.com/v0/meta/bases/appBase/tables": {
        tables: [
          {
            id: "tblTasks",
            name: "Tasks",
            primaryFieldId: "fldTitle",
            fields: [
              { id: "fldTitle", name: "Title", type: "singleLineText" },
              { id: "fldAC", name: "Acceptance Criteria", type: "multilineText" },
              { id: "fldSprint", name: "Sprint", type: "singleSelect" },
              {
                id: "fldStatus",
                name: "Handoff Status",
                type: "singleSelect",
                options: {
                  choices: [
                    { id: "sel1", name: "Design ready", color: "green" },
                    { id: "sel2", name: "QA blocked", color: "red" }
                  ]
                }
              }
            ]
          }
        ]
      }
    });

    const discovery = await new AirtableTrackerAdapter(fetcher).discoverNativeFields({
      connection: airtableConnection
    });

    expect(requests).toEqual(["https://api.airtable.com/v0/meta/bases/appBase/tables"]);
    expect(discovery.suggestedMappings).toEqual({
      acceptanceCriteria: "fldAC",
      handoffStatus: "fldStatus",
      sprint: "fldSprint"
    });
    expect(discovery.fields).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ custom: true, id: "fldTitle", name: "Title", type: "singleLineText" }),
        expect.objectContaining({
          allowedValues: ["Design ready", "QA blocked"],
          custom: true,
          id: "fldStatus",
          name: "Handoff Status",
          type: "singleSelect"
        })
      ])
    );
    expect(discovery.workflowStates).toEqual([
      { category: "Handoff Status", color: "green", id: "sel1", name: "Design ready" },
      { category: "Handoff Status", color: "red", id: "sel2", name: "QA blocked" }
    ]);
  });

  it("discovers Smartsheet columns and picklist workflow metadata", async () => {
    const { fetcher, requests } = fixtureFetcher({
      [smartsheetUrl("sheets/sheet-1/columns", { level: "2" })]: {
        data: [
          { id: 101, title: "Title", type: "TEXT_NUMBER" },
          { id: 102, title: "State", type: "PICKLIST", options: ["Open", "In Progress", "Done"] },
          { id: 103, title: "Acceptance Criteria", type: "TEXT_NUMBER" },
          { id: 104, title: "Sprint", type: "PICKLIST", options: ["Sprint 12"] },
          { id: 105, title: "Design Spec", type: "TEXT_NUMBER", lockedForUser: true }
        ]
      }
    });

    const discovery = await new SmartsheetTrackerAdapter(fetcher).discoverNativeFields({
      connection: smartsheetConnection
    });

    expect(requests).toEqual([smartsheetUrl("sheets/sheet-1/columns", { level: "2" })]);
    expect(discovery.suggestedMappings).toEqual({
      acceptanceCriteria: "103",
      designSpec: "105",
      sprint: "104"
    });
    expect(discovery.fields).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ custom: true, id: "101", name: "Title", type: "TEXT_NUMBER" }),
        expect.objectContaining({
          allowedValues: ["Open", "In Progress", "Done"],
          custom: true,
          id: "102",
          name: "State",
          type: "PICKLIST"
        }),
        expect.objectContaining({ id: "105", readOnly: true })
      ])
    );
    expect(discovery.workflowStates).toEqual([
      { category: "State", name: "Open" },
      { category: "State", name: "In Progress" },
      { category: "State", name: "Done" }
    ]);
  });

  it("discovers Notion data-source properties and status workflow metadata", async () => {
    const { fetcher, requests } = fixtureFetcher({
      "https://api.notion.com/v1/data_sources/data-source-1": {
        id: "data-source-1",
        properties: {
          Name: { id: "title", name: "Name", type: "title", title: {} },
          "Acceptance Criteria": {
            id: "ac",
            name: "Acceptance Criteria",
            type: "rich_text",
            rich_text: {}
          },
          Sprint: { id: "sprint", name: "Sprint", type: "rich_text", rich_text: {} },
          Status: {
            id: "status",
            name: "Status",
            type: "status",
            status: {
              options: [
                { id: "todo", name: "Todo", color: "gray" },
                { id: "progress", name: "In progress", color: "blue" },
                { id: "done", name: "Done", color: "green" }
              ]
            }
          }
        }
      }
    });

    const discovery = await new NotionTrackerAdapter(fetcher).discoverNativeFields({
      connection: notionConnection
    });

    expect(requests).toEqual(["https://api.notion.com/v1/data_sources/data-source-1"]);
    expect(discovery.suggestedMappings).toEqual({
      acceptanceCriteria: "ac",
      handoffStatus: "status",
      sprint: "sprint"
    });
    expect(discovery.fields).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ custom: true, id: "title", name: "Name", type: "title" }),
        expect.objectContaining({
          allowedValues: ["Todo", "In progress", "Done"],
          custom: true,
          id: "status",
          name: "Status",
          type: "status"
        })
      ])
    );
    expect(discovery.workflowStates).toEqual([
      { category: "Status", color: "gray", id: "todo", name: "Todo" },
      { category: "Status", color: "blue", id: "progress", name: "In progress" },
      { category: "Status", color: "green", id: "done", name: "Done" }
    ]);
  });

  it("discovers Coda table columns and paginates visible metadata", async () => {
    const { fetcher, requests } = fixtureFetcher({
      [codaUrl("docs/doc-1/tables/table-1/columns", { limit: "100", visibleOnly: "true" })]: {
        items: [
          { id: "c-title", name: "Name", display: true, format: { type: "text" } },
          { id: "c-ac", name: "Acceptance Criteria", format: { type: "text" } },
          { id: "c-sprint", name: "Sprint", format: { type: "select", options: ["Sprint 12"] } }
        ],
        nextPageToken: "next-1"
      },
      [codaUrl("docs/doc-1/tables/table-1/columns", {
        limit: "100",
        visibleOnly: "true",
        pageToken: "next-1"
      })]: {
        items: [
          {
            id: "c-status",
            name: "Handoff Status",
            format: {
              type: "select",
              options: [{ id: "ready", name: "Design ready" }, { name: "QA blocked" }]
            }
          }
        ]
      }
    });

    const discovery = await new CodaTrackerAdapter(fetcher).discoverNativeFields({
      connection: codaConnection
    });

    expect(requests).toEqual([
      codaUrl("docs/doc-1/tables/table-1/columns", { limit: "100", visibleOnly: "true" }),
      codaUrl("docs/doc-1/tables/table-1/columns", {
        limit: "100",
        visibleOnly: "true",
        pageToken: "next-1"
      })
    ]);
    expect(discovery.suggestedMappings).toEqual({
      acceptanceCriteria: "c-ac",
      handoffStatus: "c-status",
      sprint: "c-sprint"
    });
    expect(discovery.fields).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ custom: true, id: "c-title", name: "Name", type: "text" }),
        expect.objectContaining({
          allowedValues: ["Design ready", "QA blocked"],
          custom: true,
          id: "c-status",
          name: "Handoff Status",
          type: "select"
        })
      ])
    );
    expect(discovery.workflowStates).toEqual([
      { category: "Handoff Status", id: "ready", name: "Design ready" },
      { category: "Handoff Status", name: "QA blocked" }
    ]);
  });

  it("keeps Confluence labels/content properties under documentation metadata, not the task native-field port", () => {
    const confluence = platformProviderCatalog.confluence;

    expect(confluence.roles).toEqual(["documentation"]);
    expect(confluence.implementedCapabilities.canReadItems).toBe(false);
    expect(confluence.implementedCapabilities.canWriteComments).toBe(false);
    expect(confluence.implementedCapabilities.canPublishDocs).toBe(true);
    expect(confluence.nativeCapabilityGaps).toContain(
      "Native documentation hierarchy, search, attachments, and version history."
    );
  });
});

const plannerConnection: TrackerConnection = {
  provider: "microsoft-planner",
  profile: {
    repository: "plan-1",
    token: "graph-token"
  }
};

const projectConnection: TrackerConnection = {
  provider: "microsoft-project",
  profile: {
    baseUrl: "https://org.crm.dynamics.com",
    repository: "project-guid",
    token: "dataverse-token"
  }
};

const airtableConnection: TrackerConnection = {
  provider: "airtable",
  profile: {
    repository: "appBase/tblTasks",
    token: "airtable-token"
  }
};

const smartsheetConnection: TrackerConnection = {
  provider: "smartsheet",
  profile: {
    repository: "sheet-1",
    token: "smartsheet-token"
  }
};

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

const dataverseAttribute = (
  logicalName: string,
  label: string,
  attributeType: string,
  isCustomAttribute: boolean,
  isValidForUpdate: boolean,
  options: readonly unknown[] = []
) => ({
  LogicalName: logicalName,
  SchemaName: logicalName,
  AttributeType: attributeType,
  IsCustomAttribute: isCustomAttribute,
  IsValidForUpdate: isValidForUpdate,
  DisplayName: { UserLocalizedLabel: { Label: label } },
  RequiredLevel: { Value: "None" },
  ...(options.length > 0 ? { OptionSet: { Options: options } } : {})
});

const graphUrl = (path: string, query: Record<string, string> = {}): string =>
  url("https://graph.microsoft.com/v1.0", path, query);

const projectUrl = (path: string, query: Record<string, string> = {}): string =>
  url("https://org.crm.dynamics.com/api/data/v9.2", path, query);

const smartsheetUrl = (path: string, query: Record<string, string> = {}): string =>
  url("https://api.smartsheet.com/2.0", path, query);

const codaUrl = (path: string, query: Record<string, string> = {}): string =>
  url("https://coda.io/apis/v1", path, query);

const url = (baseUrl: string, path: string, query: Record<string, string>): string => {
  const params = new URLSearchParams(query);
  const queryString = params.toString();
  return `${baseUrl}/${path}${queryString ? `?${queryString}` : ""}`;
};

const fixtureFetcher = (
  fixtures: Record<string, unknown>
): { readonly fetcher: FetchLike; readonly requests: readonly string[] } => {
  const requests: string[] = [];
  const fetcher = vi.fn(async (input: string) => {
    requests.push(input);
    if (!(input in fixtures)) {
      throw new Error(`Missing grid/workspace deep-native fixture for ${input}`);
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
