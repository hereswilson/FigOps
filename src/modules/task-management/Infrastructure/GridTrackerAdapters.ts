import { Schema } from "effect";
import type { FetchLike } from "@core/http/FetchLike";
import { defaultFetch } from "@core/http/FetchLike";
import { EffectJsonHttpClient, defaultProviderRequestOptions } from "@core/http/EffectProviderHttp";
import {
  getGetPlannerTaskDetailsUrl,
  getGetPlannerTaskUrl,
  getListPlannerBucketTasksUrl,
  getListPlannerBucketsUrl,
  getListPlannerPlanBucketsUrl
} from "@generated/openapi/microsoft-planner";
import {
  getCreateSmartsheetRowDiscussionUrl,
  getGetSmartsheetRowUrl,
  getGetSmartsheetSheetUrl,
  getListSmartsheetColumnsUrl,
  getListSmartsheetRowDiscussionsUrl
} from "@generated/openapi/smartsheet-sheets";
import type {
  FetchTrackedItemRequest,
  IHandoffStatusWriter,
  ITaskCommentWriter,
  ITaskTrackerReader,
  SprintCoverageRequest
} from "../Domain/TaskPorts";
import {
  type DiscoverNativeFieldsRequest,
  type INativeFieldDiscovery,
  type NativeFieldDiscovery,
  suggestNativeFieldMappings,
  suggestNativeFieldMappingsWithFallbacks
} from "../Domain/NativeFieldDiscovery";
import type { SprintCoverage, TrackerComment, TrackedItem } from "../Domain/TrackedItem";
import { ProviderPaginationBudget } from "./ProviderPaginationBudget";
import {
  airtableHeaders,
  airtableSprintField,
  assertAirtable,
  assertPlanner,
  assertProject,
  assertSmartsheet,
  dataverseHeaders,
  microsoftHeaders,
  plannerApiBaseUrl,
  plannerPlanId,
  projectApiBaseUrl,
  projectId,
  smartsheetHeaders,
  smartsheetSheetId,
  smartsheetSprintColumnId
} from "./GridProviderConnections";
import {
  AirtableBaseSchemaResponseSchema,
  AirtableCommentsResponseSchema,
  AirtableRecordListSchema,
  AirtableRecordResponseSchema,
  DataverseAttributeListSchema,
  PlannerBucketListSchema,
  PlannerTaskDetailsResponseSchema,
  PlannerTaskListSchema,
  PlannerTaskResponseSchema,
  ProjectTaskListSchema,
  ProjectTaskResponseSchema,
  SmartsheetColumnListSchema,
  SmartsheetDiscussionListResponseSchema,
  SmartsheetRowResponseSchema,
  SmartsheetSheetResponseSchema
} from "./GridProviderSchemas";
import {
  type DataverseAttribute,
  coverage,
  mapAirtableComment,
  mapAirtableNativeFields,
  mapAirtableRecord,
  mapChoiceWorkflowStates,
  mapDataverseNativeFields,
  mapDataverseWorkflowStates,
  mapPlannerTask,
  mapProjectTask,
  mapSmartsheetNativeFields,
  mapSmartsheetRow,
  mapSmartsheetWorkflowStates,
  plannerNativeFields,
  selectAirtableTable,
  smartsheetCellText
} from "./GridProviderMapping";
import {
  airtableBaseSchemaUrl,
  airtableRecordUrl,
  airtableTableUrl,
  pageSize,
  plannerTaskSelect,
  plannerUrl,
  projectCoverageSelect,
  projectFieldDiscoverySelect,
  projectTaskSelect,
  projectUrl,
  smartsheetUrl
} from "./GridProviderRequests";
import {
  configuredHost,
  encodePathSegment,
  escapeAirtableFormulaString,
  trustedNextLink
} from "./GridProviderUtilities";
import { trustedShortProviderText } from "./ProviderContentTrust";
import type {
  AirtableConnection,
  AirtableRecordResponse,
  DataverseCollection,
  GraphCollection,
  PlannerBucketResponse,
  PlannerConnection,
  PlannerTaskResponse,
  ProjectConnection,
  ProjectTaskResponse,
  SmartsheetConnection,
  SmartsheetDiscussionResponse,
  SmartsheetRowResponse
} from "./GridProviderTypes";

export class MicrosoftPlannerTrackerAdapter implements ITaskTrackerReader, INativeFieldDiscovery {
  private readonly http: EffectJsonHttpClient;

  constructor(fetcher: FetchLike = defaultFetch) {
    this.http = new EffectJsonHttpClient(fetcher, "Microsoft Planner");
  }

  async discoverNativeFields(request: DiscoverNativeFieldsRequest): Promise<NativeFieldDiscovery> {
    const connection = assertPlanner(request.connection);
    const buckets = await this.getGraphPages<PlannerBucketResponse>(
      connection,
      plannerUrl(
        connection,
        getListPlannerPlanBucketsUrl(encodePathSegment(plannerPlanId(connection)))
      ),
      PlannerBucketListSchema
    );
    const fields = plannerNativeFields(buckets);

    return {
      fields,
      provider: "microsoft-planner",
      suggestedMappings: {
        ...suggestNativeFieldMappings(fields),
        acceptanceCriteria: "description",
        handoffStatus: "percentComplete",
        sprint: "bucketId",
        stagingUrl: "references"
      },
      workflowStates: buckets.map((bucket) => ({
        category: "bucket",
        id: bucket.id,
        name: bucket.name ?? bucket.id
      }))
    };
  }

  async fetchTrackedItem(request: FetchTrackedItemRequest): Promise<TrackedItem> {
    const connection = assertPlanner(request.connection);
    const [task, details] = await Promise.all([
      this.getJson(
        connection,
        getGetPlannerTaskUrl(encodePathSegment(request.itemId), {
          "$select": plannerTaskSelect
        }),
        {},
        PlannerTaskResponseSchema
      ),
      this.getJson(
        connection,
        getGetPlannerTaskDetailsUrl(encodePathSegment(request.itemId)),
        {},
        PlannerTaskDetailsResponseSchema
      )
    ]);

    return mapPlannerTask(task, details);
  }

  async getSprintCoverage(request: SprintCoverageRequest): Promise<SprintCoverage> {
    const connection = assertPlanner(request.connection);
    const buckets = await this.getGraphPages<PlannerBucketResponse>(
      connection,
      plannerUrl(connection, getListPlannerBucketsUrl({
        "$filter": `planId eq '${plannerPlanId(connection)}'`
      })),
      PlannerBucketListSchema
    );
    const bucket = buckets.find(
      (candidate) => candidate.name === request.sprintName || candidate.id === request.sprintName
    );

    if (!bucket) {
      return coverage("microsoft-planner", request.sprintName, [], request.linkedItemIds);
    }

    const tasks = await this.getGraphPages<PlannerTaskResponse>(
      connection,
      plannerUrl(connection, getListPlannerBucketTasksUrl(encodePathSegment(bucket.id))),
      PlannerTaskListSchema
    );

    return coverage(
      "microsoft-planner",
      request.sprintName,
      tasks.map((task) => task.id),
      request.linkedItemIds
    );
  }

  private async getGraphPages<TItem>(
    connection: PlannerConnection,
    firstUrl: string,
    schema: Schema.Schema<GraphCollection<TItem>, any, never>
  ): Promise<readonly TItem[]> {
    const items: TItem[] = [];
    const budget = new ProviderPaginationBudget({
      operation: "Graph pages",
      provider: "Microsoft Planner"
    });
    let nextUrl: string | undefined = firstUrl;

    while (nextUrl) {
      budget.beforeFetch();
      const page: GraphCollection<TItem> = await this.http.getJsonDecoded(nextUrl, schema, {
        headers: microsoftHeaders(connection),
        ...defaultProviderRequestOptions
      });
      items.push(...page.value);
      nextUrl = trustedNextLink(page["@odata.nextLink"], {
        allowedHosts: [configuredHost(plannerApiBaseUrl(connection))],
        providerName: "Microsoft Planner"
      });
      budget.recordCursor(nextUrl);
    }

    return items;
  }

  private async getJson<TResponse>(
    connection: PlannerConnection,
    path: string,
    query: Record<string, string>,
    schema: Schema.Schema<TResponse, any, never>
  ): Promise<TResponse> {
    return this.http.getJsonDecoded(plannerUrl(connection, path, query), schema, {
      headers: microsoftHeaders(connection),
      ...defaultProviderRequestOptions
    });
  }
}

export class MicrosoftProjectTrackerAdapter implements ITaskTrackerReader, INativeFieldDiscovery {
  private readonly http: EffectJsonHttpClient;

  constructor(fetcher: FetchLike = defaultFetch) {
    this.http = new EffectJsonHttpClient(fetcher, "Microsoft Project");
  }

  async discoverNativeFields(request: DiscoverNativeFieldsRequest): Promise<NativeFieldDiscovery> {
    const connection = assertProject(request.connection);
    const attributes = await this.getDataversePages<DataverseAttribute>(
      connection,
      projectUrl(connection, "EntityDefinitions(LogicalName='msdyn_projecttask')/Attributes", {
        "$select": projectFieldDiscoverySelect,
        "$expand": "OptionSet($select=Options)"
      }),
      DataverseAttributeListSchema
    );
    const fields = mapDataverseNativeFields(attributes);

    return {
      fields,
      provider: "microsoft-project",
      suggestedMappings: suggestNativeFieldMappingsWithFallbacks(fields, {
        acceptanceCriteria: ["acceptance criteria", "description"],
        handoffStatus: ["handoff status", "status", "state"]
      }),
      workflowStates: mapDataverseWorkflowStates(attributes)
    };
  }

  async fetchTrackedItem(request: FetchTrackedItemRequest): Promise<TrackedItem> {
    const connection = assertProject(request.connection);
    const task = await this.getJson(
      connection,
      `msdyn_projecttasks(${request.itemId})`,
      { "$select": projectTaskSelect },
      ProjectTaskResponseSchema
    );

    return mapProjectTask(task);
  }

  async getSprintCoverage(request: SprintCoverageRequest): Promise<SprintCoverage> {
    const connection = assertProject(request.connection);
    const tasks = await this.getDataversePages<ProjectTaskResponse>(
      connection,
      projectUrl(connection, "msdyn_projecttasks", {
        "$select": projectCoverageSelect,
        "$filter": `_msdyn_project_value eq ${projectId(connection)}`
      }),
      ProjectTaskListSchema
    );
    const sprintTasks = tasks.filter((task) => task.msdyn_sprintname === request.sprintName);

    return coverage(
      "microsoft-project",
      request.sprintName,
      sprintTasks.map((task) => task.msdyn_projecttaskid),
      request.linkedItemIds
    );
  }

  private async getDataversePages<TItem>(
    connection: ProjectConnection,
    firstUrl: string,
    schema: Schema.Schema<DataverseCollection<TItem>, any, never>
  ): Promise<readonly TItem[]> {
    const items: TItem[] = [];
    const budget = new ProviderPaginationBudget({
      operation: "Dataverse pages",
      provider: "Microsoft Project"
    });
    let nextUrl: string | undefined = firstUrl;

    while (nextUrl) {
      budget.beforeFetch();
      const page: DataverseCollection<TItem> = await this.http.getJsonDecoded(nextUrl, schema, {
        headers: dataverseHeaders(connection),
        ...defaultProviderRequestOptions
      });
      items.push(...page.value);
      nextUrl = trustedNextLink(page["@odata.nextLink"], {
        allowedHosts: [configuredHost(projectApiBaseUrl(connection))],
        providerName: "Microsoft Project"
      });
      budget.recordCursor(nextUrl);
    }

    return items;
  }

  private async getJson<TResponse>(
    connection: ProjectConnection,
    path: string,
    query: Record<string, string>,
    schema: Schema.Schema<TResponse, any, never>
  ): Promise<TResponse> {
    return this.http.getJsonDecoded(projectUrl(connection, path, query), schema, {
      headers: dataverseHeaders(connection),
      ...defaultProviderRequestOptions
    });
  }
}

export class AirtableTrackerAdapter
  implements ITaskTrackerReader, ITaskCommentWriter, IHandoffStatusWriter, INativeFieldDiscovery
{
  private readonly http: EffectJsonHttpClient;

  constructor(fetcher: FetchLike = defaultFetch) {
    this.http = new EffectJsonHttpClient(fetcher, "Airtable");
  }

  async discoverNativeFields(request: DiscoverNativeFieldsRequest): Promise<NativeFieldDiscovery> {
    const connection = assertAirtable(request.connection);
    const schema = await this.getJson(
      connection,
      airtableBaseSchemaUrl(connection),
      AirtableBaseSchemaResponseSchema
    );
    const table = selectAirtableTable(connection, schema.tables);
    const fields = mapAirtableNativeFields(table.fields);

    return {
      fields,
      provider: "airtable",
      suggestedMappings: suggestNativeFieldMappings(fields),
      workflowStates: mapChoiceWorkflowStates(table.fields)
    };
  }

  async fetchTrackedItem(request: FetchTrackedItemRequest): Promise<TrackedItem> {
    const connection = assertAirtable(request.connection);
    const [record, comments] = await Promise.all([
      this.getJson(
        connection,
        airtableRecordUrl(connection, request.itemId),
        AirtableRecordResponseSchema
      ),
      this.getComments(connection, request.itemId)
    ]);

    return mapAirtableRecord(connection, record, comments);
  }

  async getSprintCoverage(request: SprintCoverageRequest): Promise<SprintCoverage> {
    const connection = assertAirtable(request.connection);
    const records = await this.getAirtablePages(connection, {
      filterByFormula: `{${airtableSprintField(connection)}}='${escapeAirtableFormulaString(
        request.sprintName
      )}'`,
      pageSize: String(pageSize)
    });

    return coverage(
      "airtable",
      request.sprintName,
      records.map((record) => record.id),
      request.linkedItemIds
    );
  }

  async addComment(request: Parameters<ITaskCommentWriter["addComment"]>[0]): Promise<boolean> {
    const connection = assertAirtable(request.connection);
    await this.http.requestOk(`${airtableRecordUrl(connection, request.itemId)}/comments`, {
      method: "POST",
      headers: {
        ...airtableHeaders(connection),
        "Content-Type": "application/json"
      },
      body: {
        text: request.markdownMessage
      },
      ...defaultProviderRequestOptions
    });

    return true;
  }

  async pushHandoffStatus(
    request: Parameters<IHandoffStatusWriter["pushHandoffStatus"]>[0]
  ): Promise<boolean> {
    const connection = assertAirtable(request.connection);
    const field = connection.fieldMappings?.handoffStatus;
    if (!field) {
      throw new Error("No Airtable handoff status field is configured.");
    }

    await this.http.requestOk(airtableRecordUrl(connection, request.itemId), {
      method: "PATCH",
      headers: {
        ...airtableHeaders(connection),
        "Content-Type": "application/json"
      },
      body: {
        fields: {
          [field]: trustedShortProviderText(request.status)
        }
      },
      ...defaultProviderRequestOptions
    });

    return true;
  }

  private async getComments(
    connection: AirtableConnection,
    recordId: string
  ): Promise<readonly TrackerComment[]> {
    const response = await this.getJson(
      connection,
      `${airtableRecordUrl(connection, recordId)}/comments`,
      AirtableCommentsResponseSchema
    );

    return (response.comments ?? []).map(mapAirtableComment);
  }

  private async getAirtablePages(
    connection: AirtableConnection,
    initialQuery: Record<string, string>
  ): Promise<readonly AirtableRecordResponse[]> {
    const records: AirtableRecordResponse[] = [];
    const budget = new ProviderPaginationBudget({
      operation: "record pages",
      provider: "Airtable"
    });
    let offset: string | undefined;

    do {
      budget.beforeFetch();
      const response = await this.getJson(
        connection,
        airtableTableUrl(connection, { ...initialQuery, ...(offset ? { offset } : {}) }),
        AirtableRecordListSchema
      );
      records.push(...(response.records ?? []));
      offset = response.offset;
      budget.recordCursor(offset);
    } while (offset);

    return records;
  }

  private async getJson<TResponse>(
    connection: AirtableConnection,
    url: string,
    schema: Schema.Schema<TResponse, any, never>
  ): Promise<TResponse> {
    return this.http.getJsonDecoded(url, schema, {
      headers: airtableHeaders(connection),
      ...defaultProviderRequestOptions
    });
  }
}

export class SmartsheetTrackerAdapter
  implements ITaskTrackerReader, ITaskCommentWriter, IHandoffStatusWriter, INativeFieldDiscovery
{
  private readonly http: EffectJsonHttpClient;

  constructor(fetcher: FetchLike = defaultFetch) {
    this.http = new EffectJsonHttpClient(fetcher, "Smartsheet");
  }

  async discoverNativeFields(request: DiscoverNativeFieldsRequest): Promise<NativeFieldDiscovery> {
    const connection = assertSmartsheet(request.connection);
    const response = await this.getJson(
      connection,
      getListSmartsheetColumnsUrl(encodePathSegment(smartsheetSheetId(connection)), {
        level: "2"
      }),
      {},
      SmartsheetColumnListSchema
    );
    const columns = response.data ?? [];
    const fields = mapSmartsheetNativeFields(columns);

    return {
      fields,
      provider: "smartsheet",
      suggestedMappings: suggestNativeFieldMappings(fields),
      workflowStates: mapSmartsheetWorkflowStates(columns)
    };
  }

  async fetchTrackedItem(request: FetchTrackedItemRequest): Promise<TrackedItem> {
    const connection = assertSmartsheet(request.connection);
    const [row, discussions] = await Promise.all([
      this.getJson(
        connection,
        getGetSmartsheetRowUrl(
          encodePathSegment(smartsheetSheetId(connection)),
          encodePathSegment(request.itemId),
          { include: "discussions" }
        ),
        {},
        SmartsheetRowResponseSchema
      ),
      this.getRowDiscussions(connection, request.itemId)
    ]);

    return mapSmartsheetRow(connection, row, discussions);
  }

  async getSprintCoverage(request: SprintCoverageRequest): Promise<SprintCoverage> {
    const connection = assertSmartsheet(request.connection);
    const rows: SmartsheetRowResponse[] = [];
    const budget = new ProviderPaginationBudget({
      operation: "sheet pages",
      provider: "Smartsheet"
    });
    let page = 1;

    while (true) {
      budget.beforeFetch();
      const response = await this.getJson(
        connection,
        getGetSmartsheetSheetUrl(encodePathSegment(smartsheetSheetId(connection)), {
          page: String(page),
          pageSize: String(pageSize)
        }),
        {},
        SmartsheetSheetResponseSchema
      );
      rows.push(...(response.rows ?? []));
      const totalPages = response.totalPages ?? page;
      if (page >= totalPages) {
        break;
      }
      page += 1;
    }

    const sprintRows = rows.filter(
      (row) => smartsheetCellText(row.cells, smartsheetSprintColumnId(connection)) === request.sprintName
    );

    return coverage(
      "smartsheet",
      request.sprintName,
      sprintRows.map((row) => String(row.id)),
      request.linkedItemIds
    );
  }

  async addComment(request: Parameters<ITaskCommentWriter["addComment"]>[0]): Promise<boolean> {
    const connection = assertSmartsheet(request.connection);
    await this.http.requestOk(
      smartsheetUrl(
        connection,
        getCreateSmartsheetRowDiscussionUrl(
          encodePathSegment(smartsheetSheetId(connection)),
          encodePathSegment(request.itemId)
        )
      ),
      {
        method: "POST",
        headers: {
          ...smartsheetHeaders(connection),
          "Content-Type": "application/json"
        },
        body: {
          comment: {
            text: request.markdownMessage
          }
        },
        ...defaultProviderRequestOptions
      }
    );

    return true;
  }

  async pushHandoffStatus(
    request: Parameters<IHandoffStatusWriter["pushHandoffStatus"]>[0]
  ): Promise<boolean> {
    const connection = assertSmartsheet(request.connection);
    const columnId = connection.fieldMappings?.handoffStatus;
    if (!columnId) {
      throw new Error("No Smartsheet handoff status column is configured.");
    }

    await this.http.requestOk(
      smartsheetUrl(connection, `sheets/${encodePathSegment(smartsheetSheetId(connection))}/rows`),
      {
        method: "PUT",
        headers: {
          ...smartsheetHeaders(connection),
          "Content-Type": "application/json"
        },
        body: [
          {
            id: numberOrText(request.itemId),
            cells: [
              {
                columnId: numberOrText(columnId),
                value: trustedShortProviderText(request.status)
              }
            ]
          }
        ],
        ...defaultProviderRequestOptions
      }
    );

    return true;
  }

  private async getRowDiscussions(
    connection: SmartsheetConnection,
    rowId: string
  ): Promise<readonly SmartsheetDiscussionResponse[]> {
    const discussions: SmartsheetDiscussionResponse[] = [];
    const budget = new ProviderPaginationBudget({
      operation: "row discussions",
      provider: "Smartsheet"
    });
    let page = 1;

    while (true) {
      budget.beforeFetch();
      const response = await this.getJson(
        connection,
        getListSmartsheetRowDiscussionsUrl(
          encodePathSegment(smartsheetSheetId(connection)),
          encodePathSegment(rowId),
          {
            include: "comments",
            page: String(page),
            pageSize: String(pageSize)
          }
        ),
        {},
        SmartsheetDiscussionListResponseSchema
      );
      discussions.push(...(response.data ?? []));
      const totalPages = response.totalPages ?? page;
      if (page >= totalPages) {
        break;
      }
      page += 1;
    }

    return discussions;
  }

  private async getJson<TResponse>(
    connection: SmartsheetConnection,
    path: string,
    query: Record<string, string>,
    schema: Schema.Schema<TResponse, any, never>
  ): Promise<TResponse> {
    return this.http.getJsonDecoded(smartsheetUrl(connection, path, query), schema, {
      headers: smartsheetHeaders(connection),
      ...defaultProviderRequestOptions
    });
  }
}

const numberOrText = (value: string): number | string => {
  const numeric = Number(value);
  return Number.isFinite(numeric) && value.trim().length > 0 ? numeric : value;
};
