import { describe, expect, it, vi } from "vitest";
import type { FetchLike } from "@core/http/FetchLike";
import {
  AhaRoadmapsTrackerAdapter,
  JiraAlignTrackerAdapter,
  ProductboardTrackerAdapter,
  RallyTrackerAdapter,
  ServiceNowAgileTrackerAdapter,
  TargetprocessTrackerAdapter
} from "@modules/task-management/Infrastructure/ProductPlanningTrackerAdapters";

describe("deep-native product planning field discovery", () => {
  it("discovers Productboard custom field definitions from the native field API", async () => {
    const { fetcher, requests } = fixtureFetcher({
      "https://api.productboard.com/v2/custom-field-definitions": {
        data: [
          { id: "cf-ac", name: "Acceptance Criteria", type: "text" },
          { id: "cf-design", name: "Design Spec", type: "url" },
          {
            id: "cf-handoff",
            name: "Handoff Status",
            type: "single-select",
            options: [{ name: "Ready for dev" }, { value: "Needs QA" }]
          }
        ]
      }
    });

    const discovery = await new ProductboardTrackerAdapter(fetcher).discoverNativeFields({
      connection: { provider: "productboard", profile: { token: "pb-token" } }
    });

    expect(requests).toEqual(["https://api.productboard.com/v2/custom-field-definitions"]);
    expect(discovery).toMatchObject({
      provider: "productboard",
      suggestedMappings: {
        acceptanceCriteria: "cf-ac",
        designSpec: "cf-design",
        handoffStatus: "cf-handoff"
      },
      workflowStates: []
    });
    expect(discovery.fields).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          allowedValues: ["Ready for dev", "Needs QA"],
          custom: true,
          id: "cf-handoff",
          type: "single-select"
        })
      ])
    );
  });

  it("discovers Aha! custom field definitions, option values, and sample workflow status", async () => {
    const { fetcher, requests } = fixtureFetcher({
      "https://figops.aha.io/api/v1/custom_field_definitions": {
        custom_field_definitions: [
          {
            id: "1001",
            key: "acceptance_criteria",
            name: "Acceptance Criteria",
            type: "note",
            custom_fieldable_type: "Feature"
          },
          {
            id: "1002",
            key: "handoff_status",
            name: "Handoff Status",
            type: "predefined_choice",
            custom_fieldable_type: "Feature"
          },
          {
            id: "1003",
            key: "design_spec",
            name: "Design Spec",
            type: "url",
            custom_fieldable_type: "Feature"
          }
        ]
      },
      "https://figops.aha.io/api/v1/custom_field_definitions/1002/options": {
        custom_field_options: [{ id: "1", value: "Ready for dev" }, { name: "Needs QA" }]
      },
      "https://figops.aha.io/api/v1/features/APP-1?fields=workflow_status": {
        feature: {
          workflow_status: {
            id: "wf-2",
            name: "In progress",
            color: "#0f62fe",
            category: "In progress"
          }
        }
      }
    });

    const discovery = await new AhaRoadmapsTrackerAdapter(fetcher).discoverNativeFields({
      connection: {
        provider: "aha-roadmaps",
        profile: { baseUrl: "https://figops.aha.io", token: "aha-token" }
      },
      sampleItemId: "APP-1"
    });

    expect(requests).toEqual([
      "https://figops.aha.io/api/v1/custom_field_definitions",
      "https://figops.aha.io/api/v1/custom_field_definitions/1002/options",
      "https://figops.aha.io/api/v1/features/APP-1?fields=workflow_status"
    ]);
    expect(discovery.suggestedMappings).toEqual({
      acceptanceCriteria: "acceptance_criteria",
      designSpec: "design_spec",
      handoffStatus: "handoff_status"
    });
    expect(discovery.fields).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          allowedValues: ["Ready for dev", "Needs QA"],
          custom: true,
          id: "handoff_status",
          type: "predefined_choice"
        })
      ])
    );
    expect(discovery.workflowStates).toEqual([
      { category: "In progress", color: "#0f62fe", id: "wf-2", name: "In progress" }
    ]);
  });

  it("discovers ServiceNow Agile dictionary fields and choice-backed workflow states", async () => {
    const { fetcher, requests } = fixtureFetcher({
      [serviceNowDictionaryUrl()]: {
        result: [
          {
            element: "short_description",
            column_label: "Short description",
            internal_type: "string",
            mandatory: "true",
            read_only: "false"
          },
          {
            element: "u_acceptance_criteria",
            column_label: "Acceptance Criteria",
            internal_type: "html",
            mandatory: "false",
            read_only: "false"
          },
          {
            element: "u_handoff_status",
            column_label: "Handoff Status",
            internal_type: "choice",
            mandatory: "false",
            read_only: "false"
          },
          {
            element: "sprint",
            column_label: "Sprint",
            internal_type: "reference",
            mandatory: "false",
            read_only: "false"
          }
        ]
      },
      [serviceNowStateChoicesUrl()]: {
        result: [
          { value: "1", label: "Draft" },
          { value: "2", label: "Ready for dev" }
        ]
      }
    });

    const discovery = await new ServiceNowAgileTrackerAdapter(fetcher).discoverNativeFields({
      connection: {
        provider: "servicenow-agile",
        profile: { baseUrl: "https://figops.service-now.com", token: "sn-token" }
      }
    });

    expect(requests).toEqual([serviceNowDictionaryUrl(), serviceNowStateChoicesUrl()]);
    expect(discovery).toMatchObject({
      provider: "servicenow-agile",
      suggestedMappings: {
        acceptanceCriteria: "u_acceptance_criteria",
        handoffStatus: "u_handoff_status",
        sprint: "sprint"
      }
    });
    expect(discovery.workflowStates).toEqual([
      { id: "1", name: "Draft" },
      { id: "2", name: "Ready for dev" }
    ]);
  });

  it("discovers Jira Align story edit metadata and state values", async () => {
    const { fetcher, requests } = fixtureFetcher({
      "https://figops.agilecraft.com/rest/align/api/2/stories/42/editmeta": {
        fields: {
          customfield_90791: {
            key: "customfield_90791",
            name: "Acceptance Criteria",
            required: true,
            schema: { type: "string", customId: 90791 }
          },
          customfield_90792: {
            key: "customfield_90792",
            name: "Handoff Status",
            required: false,
            schema: { type: "option", customId: 90792 },
            allowedValues: [{ id: 11, value: "Ready for dev" }]
          },
          state: {
            key: "state",
            name: "State",
            required: false,
            schema: { type: "option" },
            allowedValues: [
              { id: 1, value: "Not Started" },
              { id: 2, value: "In Progress" }
            ]
          }
        }
      }
    });

    const discovery = await new JiraAlignTrackerAdapter(fetcher).discoverNativeFields({
      connection: {
        provider: "jira-align",
        profile: { baseUrl: "https://figops.agilecraft.com", token: "ja-token" }
      },
      sampleItemId: "42"
    });

    expect(requests).toEqual([
      "https://figops.agilecraft.com/rest/align/api/2/stories/42/editmeta"
    ]);
    expect(discovery.suggestedMappings).toEqual({
      acceptanceCriteria: "customfield_90791",
      handoffStatus: "customfield_90792"
    });
    expect(discovery.workflowStates).toEqual([
      { id: "1", name: "Not Started" },
      { id: "2", name: "In Progress" }
    ]);
  });

  it("discovers Rally attribute definitions and allowed schedule states", async () => {
    const { fetcher, requests } = fixtureFetcher({
      [rallyTypeDefinitionUrl()]: {
        QueryResult: {
          Results: [{ ObjectID: 1001, _ref: "https://rally1.rallydev.com/slm/webservice/v2.0/typedefinition/1001" }]
        }
      },
      [rallyAttributesUrl()]: {
        QueryResult: {
          Results: [
            {
              ObjectID: 2001,
              ElementName: "Name",
              Name: "Name",
              Type: "string",
              Custom: false,
              ReadOnly: false,
              Required: true
            },
            {
              ObjectID: 2002,
              ElementName: "c_AcceptanceCriteria",
              Name: "Acceptance Criteria",
              Type: "text",
              Custom: true,
              ReadOnly: false,
              Required: false
            },
            {
              ObjectID: 2003,
              ElementName: "ScheduleState",
              Name: "Schedule State",
              Type: "string",
              Custom: false,
              AllowedValues: {
                _ref: "https://rally1.rallydev.com/slm/webservice/v2.0/AttributeDefinition/2003/AllowedValues",
                Count: 2
              }
            }
          ]
        }
      },
      [rallyScheduleStateAllowedValuesUrl()]: {
        QueryResult: {
          Results: [{ StringValue: "Defined" }, { StringValue: "In-Progress" }]
        }
      }
    });

    const discovery = await new RallyTrackerAdapter(fetcher).discoverNativeFields({
      connection: { provider: "rally", profile: { token: "rally-token" } }
    });

    expect(requests).toEqual([
      rallyTypeDefinitionUrl(),
      rallyAttributesUrl(),
      rallyScheduleStateAllowedValuesUrl()
    ]);
    expect(discovery).toMatchObject({
      provider: "rally",
      suggestedMappings: {
        acceptanceCriteria: "c_AcceptanceCriteria"
      }
    });
    expect(discovery.workflowStates).toEqual([
      { name: "Defined" },
      { name: "In-Progress" }
    ]);
  });

  it("discovers Targetprocess custom field metadata and entity states for cloud or on-premise URLs", async () => {
    const { fetcher, requests } = fixtureFetcher({
      "https://targetprocess.company.test/api/v1/index/meta?format=json": {
        Entities: [
          {
            Name: "UserStory",
            Properties: [
              { Name: "Name", Type: "String", Required: true },
              { Name: "Description", Type: "RichText", Required: false }
            ]
          }
        ],
        CustomFields: [
          {
            Name: "Acceptance Criteria",
            EntityType: "UserStory",
            FieldType: "Rich Text",
            Required: true
          },
          {
            Name: "Design Spec",
            EntityType: "UserStory",
            FieldType: "URL",
            Required: false
          }
        ]
      },
      [targetprocessEntityStatesUrl("https://targetprocess.company.test")]: {
        Items: [{ Id: 1, Name: "Open" }, { Id: 2, Name: "Done" }]
      }
    });

    const discovery = await new TargetprocessTrackerAdapter(fetcher).discoverNativeFields({
      connection: {
        provider: "targetprocess-on-premise",
        profile: { baseUrl: "https://targetprocess.company.test", token: "tp-token" }
      }
    });

    expect(requests).toEqual([
      "https://targetprocess.company.test/api/v1/index/meta?format=json",
      targetprocessEntityStatesUrl("https://targetprocess.company.test")
    ]);
    expect(discovery.suggestedMappings).toEqual({
      acceptanceCriteria: "AcceptanceCriteria",
      designSpec: "DesignSpec"
    });
    expect(discovery.workflowStates).toEqual([
      { id: "1", name: "Open" },
      { id: "2", name: "Done" }
    ]);
  });

  it.todo("uses backend-assisted admin/OAuth context for full Aha! workflow transition rules");
  it.todo("uses backend-assisted Productboard webhooks for continuous custom field value sync");
  it.todo("uses backend-assisted ServiceNow ACL diagnostics for locked sys_dictionary/sys_choice tables");
});

const serviceNowDictionaryUrl = (): string =>
  withParams("https://figops.service-now.com/api/now/table/sys_dictionary", [
    ["sysparm_query", "name=rm_story^active=true"],
    ["sysparm_fields", "element,column_label,internal_type,mandatory,read_only"],
    ["sysparm_display_value", "true"]
  ]);

const serviceNowStateChoicesUrl = (): string =>
  withParams("https://figops.service-now.com/api/now/table/sys_choice", [
    ["sysparm_query", "name=rm_story^element=state^inactive=false"],
    ["sysparm_fields", "value,label,sequence"],
    ["sysparm_display_value", "true"]
  ]);

const rallyTypeDefinitionUrl = (): string =>
  withParams("https://rally1.rallydev.com/slm/webservice/v2.0/typedefinition", [
    ["query", "(Name = HierarchicalRequirement)"],
    ["fetch", "ObjectID,Name"]
  ]);

const rallyAttributesUrl = (): string =>
  withParams("https://rally1.rallydev.com/slm/webservice/v2.0/TypeDefinition/1001/Attributes", [
    ["pagesize", "200"],
    [
      "fetch",
      "ObjectID,ElementName,Name,Type,AttributeType,Custom,ReadOnly,Required,Constrained,AllowedValues"
    ]
  ]);

const rallyScheduleStateAllowedValuesUrl = (): string =>
  withParams(
    "https://rally1.rallydev.com/slm/webservice/v2.0/AttributeDefinition/2003/AllowedValues",
    [
      ["pagesize", "200"],
      ["fetch", "StringValue,Value,Name"]
    ]
  );

const targetprocessEntityStatesUrl = (baseUrl: string): string =>
  withParams(`${baseUrl}/api/v1/EntityStates`, [
    ["format", "json"],
    ["include", "[Id,Name,NumericPriority]"],
    ["where", "(EntityType.Name eq 'UserStory')"]
  ]);

const fixtureFetcher = (
  fixtures: Record<string, unknown>
): { readonly fetcher: FetchLike; readonly requests: readonly string[] } => {
  const requests: string[] = [];
  const fetcher = vi.fn(async (input: string) => {
    requests.push(input);
    if (!(input in fixtures)) {
      throw new Error(`Missing product-planning deep-native fixture for ${input}`);
    }

    return ok(fixtures[input]);
  });

  return { fetcher, requests };
};

const ok = (json: unknown) => ({
  ok: true,
  status: 200,
  statusText: "OK",
  json: async () => json
});

const withParams = (
  url: string,
  params: readonly (readonly [string, string])[]
): string => {
  const query = new URLSearchParams();
  params.forEach(([key, value]) => query.append(key, value));
  return `${url}?${query.toString()}`;
};
