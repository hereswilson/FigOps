import { Schema } from "effect";
import type { FetchLike } from "@core/http/FetchLike";
import { defaultFetch } from "@core/http/FetchLike";
import { EffectGraphQlClient, EffectJsonHttpClient, defaultProviderRequestOptions } from "@core/http/EffectProviderHttp";
import {
  getCreateClickUpTaskCommentUrl,
  getGetClickUpListUrl,
  getGetClickUpTaskUrl,
  getListClickUpCustomFieldsUrl,
  getListClickUpTaskCommentsUrl,
  getListClickUpTasksUrl
} from "@generated/openapi/clickup-tasks";
import type {
  FetchTrackedItemRequest,
  IHandoffStatusWriter,
  ITaskCommentWriter,
  ITaskTrackerReader,
  SprintCoverageRequest
} from "../Domain/TaskPorts";
import type {
  DiscoverNativeFieldsRequest,
  INativeFieldDiscovery,
  NativeFieldDiscovery
} from "../Domain/NativeFieldDiscovery";
import { suggestNativeFieldMappings } from "../Domain/NativeFieldDiscovery";
import type { SprintCoverage, TrackedItem } from "../Domain/TrackedItem";
import {
  mondayCreateUpdateDocument,
  mondayItemDocument,
  mondayNativeFieldsDocument,
  mondayNextItemsPageDocument,
  mondaySprintCoverageDocument,
  mondayUpdateHandoffStatusDocument
} from "./TaskToolsGraphQlDocuments";
import { ProviderPaginationBudget } from "./ProviderPaginationBudget";
import {
  assertClickUp,
  assertMonday,
  assertTrello,
  clickUpHeaders,
  clickUpListId,
  clickUpUrl,
  mondayApiBaseUrl,
  mondayBoardId,
  mondayHeaders,
  trelloBoardId,
  trelloListId,
  trelloUrl
} from "./TaskToolsProviderConnections";
import {
  ClickUpCommentsResponseSchema,
  ClickUpCustomFieldsResponseSchema,
  ClickUpListResponseSchema,
  ClickUpTaskResponseSchema,
  ClickUpTasksResponseSchema,
  MondayCreateUpdateDataSchema,
  MondayItemDataSchema,
  MondayNativeFieldsDataSchema,
  MondayNextItemsPageDataSchema,
  MondaySprintCoverageDataSchema,
  TrelloActionListSchema,
  TrelloCardListSchema,
  TrelloCardResponseSchema,
  TrelloCustomFieldListSchema,
  TrelloLabelListSchema,
  TrelloListListSchema
} from "./TaskToolsProviderSchemas";
import {
  clickUpBuiltInFields,
  mapClickUpCustomField,
  mapClickUpTask,
  mapClickUpWorkflowState,
  mapMondayColumnMetadata,
  mapMondayColumnWorkflowStates,
  mapMondayGroup,
  mapMondayItem,
  mapTrelloCard,
  mapTrelloCustomField,
  mapTrelloListWorkflowState,
  trelloBuiltInFields
} from "./TaskToolsProviderMapping";
import {
  arrayOrEmpty,
  coverage,
  encodePathSegment
} from "./TaskToolsProviderUtilities";
import type {
  ClickUpConnection,
  ClickUpCustomFieldsResponse,
  ClickUpListResponse,
  ClickUpTaskResponse,
  ClickUpTasksResponse,
  MondayConnection,
  MondayCreateUpdateData,
  MondayItemResponse,
  MondayNativeFieldsData,
  MondayNextItemsPageData,
  MondaySprintCoverageData,
  TrelloActionResponse,
  TrelloCardResponse,
  TrelloConnection,
  TrelloCustomFieldResponse,
  TrelloLabelResponse,
  TrelloListResponse
} from "./TaskToolsProviderTypes";
import { trustedShortProviderText } from "./ProviderContentTrust";

export class MondayTrackerAdapter
  implements ITaskTrackerReader, ITaskCommentWriter, IHandoffStatusWriter, INativeFieldDiscovery
{
  constructor(private readonly fetcher: FetchLike = defaultFetch) {}

  async fetchTrackedItem(request: FetchTrackedItemRequest): Promise<TrackedItem> {
    const connection = assertMonday(request.connection);
    const response = await this.graphql(
      connection,
      mondayItemDocument.source,
      { itemId: request.itemId },
      MondayItemDataSchema
    );
    const item = response.items?.[0];
    if (!item) {
      throw new Error(`monday item ${request.itemId} was not found.`);
    }

    return mapMondayItem(item, request.itemId, connection);
  }

  async getSprintCoverage(request: SprintCoverageRequest): Promise<SprintCoverage> {
    const connection = assertMonday(request.connection);
    const items: MondayItemResponse[] = [];
    const budget = new ProviderPaginationBudget({
      operation: "sprint coverage",
      provider: "monday"
    });
    budget.beforeFetch();
    const initialPage = await this.graphql<MondaySprintCoverageData>(
      connection,
      mondaySprintCoverageDocument.source,
      {
        boardId: mondayBoardId(connection)
      },
      MondaySprintCoverageDataSchema
    );
    let page = initialPage.boards?.[0]?.items_page;
    budget.recordCursor(page?.cursor);
    items.push(...arrayOrEmpty<MondayItemResponse>(page?.items));

    while (page?.cursor) {
      budget.beforeFetch();
      const next = await this.graphql<MondayNextItemsPageData>(
        connection,
        mondayNextItemsPageDocument.source,
        {
          cursor: page.cursor
        },
        MondayNextItemsPageDataSchema
      );
      page = next.next_items_page;
      budget.recordCursor(page?.cursor);
      items.push(...arrayOrEmpty<MondayItemResponse>(page?.items));
    }

    const sprintItemIds = items.flatMap((item) =>
      item.group?.title === request.sprintName ? [String(item.id ?? "")] : []
    );

    return coverage(connection.provider, request.sprintName, sprintItemIds, request.linkedItemIds);
  }

  async addComment(request: Parameters<ITaskCommentWriter["addComment"]>[0]): Promise<boolean> {
    const connection = assertMonday(request.connection);
    const response = await this.graphql<MondayCreateUpdateData>(
      connection,
      mondayCreateUpdateDocument.source,
      {
        itemId: request.itemId,
        body: request.markdownMessage
      },
      MondayCreateUpdateDataSchema
    );

    return Boolean(response.create_update?.id);
  }

  async pushHandoffStatus(
    request: Parameters<IHandoffStatusWriter["pushHandoffStatus"]>[0]
  ): Promise<boolean> {
    const connection = assertMonday(request.connection);
    const columnId = connection.fieldMappings?.handoffStatus ?? "status";
    const response = await this.graphql<MondayHandoffStatusData>(
      connection,
      mondayUpdateHandoffStatusDocument.source,
      {
        boardId: mondayBoardId(connection),
        itemId: request.itemId,
        columnId,
        value: JSON.stringify({ label: trustedShortProviderText(request.status) })
      },
      MondayHandoffStatusDataSchema
    );

    return Boolean(response.change_column_value?.id);
  }

  async discoverNativeFields(
    request: DiscoverNativeFieldsRequest
  ): Promise<NativeFieldDiscovery> {
    const connection = assertMonday(request.connection);
    const response = await this.graphql<MondayNativeFieldsData>(
      connection,
      mondayNativeFieldsDocument.source,
      {
        boardId: mondayBoardId(connection)
      },
      MondayNativeFieldsDataSchema
    );
    const board = response.boards?.[0];
    const columns = board?.columns ?? [];
    const fields = columns.flatMap(mapMondayColumnMetadata);

    return {
      provider: connection.provider,
      fields,
      suggestedMappings: suggestNativeFieldMappings(fields),
      workflowStates: [
        ...columns.flatMap(mapMondayColumnWorkflowStates),
        ...(board?.groups ?? []).flatMap(mapMondayGroup)
      ]
    };
  }

  private async graphql<TData>(
    connection: MondayConnection,
    query: string,
    variables: Record<string, unknown>,
    schema: Schema.Schema<TData, any, never>
  ): Promise<TData> {
    return new EffectGraphQlClient(this.fetcher, {
      endpoint: mondayApiBaseUrl(connection),
      provider: "monday",
      headers: mondayHeaders(connection)
    }).sendDecoded(query, variables, schema, {
      ...defaultProviderRequestOptions
    });
  }
}

export class TrelloTrackerAdapter
  implements ITaskTrackerReader, ITaskCommentWriter, IHandoffStatusWriter, INativeFieldDiscovery
{
  private readonly http: EffectJsonHttpClient;

  constructor(fetcher: FetchLike = defaultFetch) {
    this.http = new EffectJsonHttpClient(fetcher, "Trello");
  }

  async fetchTrackedItem(request: FetchTrackedItemRequest): Promise<TrackedItem> {
    const connection = assertTrello(request.connection);
    const [card, actions] = await Promise.all([
      this.getJson<TrelloCardResponse>(connection, `cards/${request.itemId}`, {
        fields: "id,shortLink,name,desc,closed,url,labels"
      }, TrelloCardResponseSchema),
      this.getJson<readonly TrelloActionResponse[]>(connection, `cards/${request.itemId}/actions`, {
        filter: "commentCard",
        limit: "100"
      }, TrelloActionListSchema)
    ]);

    return mapTrelloCard(card, request.itemId, actions);
  }

  async getSprintCoverage(request: SprintCoverageRequest): Promise<SprintCoverage> {
    const connection = assertTrello(request.connection);
    const cards = await this.getJson<readonly TrelloCardResponse[]>(
      connection,
      `lists/${trelloListId(connection)}/cards`,
      {
        fields: "id,closed",
        limit: "1000"
      },
      TrelloCardListSchema
    );
    const openCardIds = arrayOrEmpty<TrelloCardResponse>(cards).flatMap((card) =>
      card.closed ? [] : [card.id ?? ""]
    );

    return coverage("trello", request.sprintName, openCardIds, request.linkedItemIds);
  }

  async addComment(request: Parameters<ITaskCommentWriter["addComment"]>[0]): Promise<boolean> {
    const connection = assertTrello(request.connection);
    await this.postJson(connection, `cards/${request.itemId}/actions/comments`, {
      text: request.markdownMessage
    });
    return true;
  }

  async pushHandoffStatus(
    request: Parameters<IHandoffStatusWriter["pushHandoffStatus"]>[0]
  ): Promise<boolean> {
    const connection = assertTrello(request.connection);
    await this.putJson(connection, `cards/${request.itemId}`, {
      idList: trustedShortProviderText(request.status)
    });
    return true;
  }

  async discoverNativeFields(
    request: DiscoverNativeFieldsRequest
  ): Promise<NativeFieldDiscovery> {
    const connection = assertTrello(request.connection);
    const boardId = trelloBoardId(connection);
    const [customFields, labels, lists] = await Promise.all([
      this.getJson<readonly TrelloCustomFieldResponse[]>(
        connection,
        `boards/${boardId}/customFields`,
        {},
        TrelloCustomFieldListSchema
      ),
      this.getJson<readonly TrelloLabelResponse[]>(
        connection,
        `boards/${boardId}/labels`,
        { limit: "1000" },
        TrelloLabelListSchema
      ),
      this.getJson<readonly TrelloListResponse[]>(
        connection,
        `boards/${boardId}/lists`,
        { filter: "open" },
        TrelloListListSchema
      )
    ]);
    const fields = [
      ...customFields.flatMap(mapTrelloCustomField),
      ...trelloBuiltInFields(labels)
    ];

    return {
      provider: "trello",
      fields,
      suggestedMappings: suggestNativeFieldMappings(fields),
      workflowStates: lists.flatMap(mapTrelloListWorkflowState)
    };
  }

  private async getJson<TResponse>(
    connection: TrelloConnection,
    path: string,
    query: Record<string, string>,
    schema: Schema.Schema<TResponse, any, never>
  ): Promise<TResponse> {
    return this.http.getJsonDecoded(trelloUrl(connection, path, query), schema, {
      headers: { Accept: "application/json" },
      ...defaultProviderRequestOptions
    });
  }

  private async postJson(
    connection: TrelloConnection,
    path: string,
    body: unknown
  ): Promise<void> {
    await this.http.requestOk(trelloUrl(connection, path), {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json"
      },
      body,
      ...defaultProviderRequestOptions
    });
  }

  private async putJson(
    connection: TrelloConnection,
    path: string,
    body: unknown
  ): Promise<void> {
    await this.http.requestOk(trelloUrl(connection, path), {
      method: "PUT",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json"
      },
      body,
      ...defaultProviderRequestOptions
    });
  }
}

export class ClickUpTrackerAdapter
  implements ITaskTrackerReader, ITaskCommentWriter, IHandoffStatusWriter, INativeFieldDiscovery
{
  private readonly http: EffectJsonHttpClient;

  constructor(fetcher: FetchLike = defaultFetch) {
    this.http = new EffectJsonHttpClient(fetcher, "ClickUp");
  }

  async fetchTrackedItem(request: FetchTrackedItemRequest): Promise<TrackedItem> {
    const connection = assertClickUp(request.connection);
    const [task, comments] = await Promise.all([
      this.getJson<ClickUpTaskResponse>(
        connection,
        getGetClickUpTaskUrl(encodePathSegment(request.itemId), {
          include_markdown_description: "true"
        }),
        {},
        ClickUpTaskResponseSchema
      ),
      this.getJson(
        connection,
        getListClickUpTaskCommentsUrl(encodePathSegment(request.itemId)),
        {},
        ClickUpCommentsResponseSchema
      )
    ]);

    return mapClickUpTask(task, request.itemId, comments.comments ?? []);
  }

  async getSprintCoverage(request: SprintCoverageRequest): Promise<SprintCoverage> {
    const connection = assertClickUp(request.connection);
    const tasks: ClickUpTaskResponse[] = [];
    const budget = new ProviderPaginationBudget({
      operation: "sprint coverage",
      provider: "ClickUp"
    });
    let page = 0;

    while (true) {
      budget.beforeFetch();
      const response = await this.getJson<ClickUpTasksResponse>(
        connection,
        getListClickUpTasksUrl(encodePathSegment(clickUpListId(connection)), {
          page: String(page),
          include_closed: "true"
        }),
        {},
        ClickUpTasksResponseSchema
      );
      const pageTasks = arrayOrEmpty<ClickUpTaskResponse>(response.tasks);
      if (pageTasks.length === 0) {
        break;
      }
      tasks.push(...pageTasks);
      page += 1;
    }

    const visibleTaskIds = tasks.flatMap((task) => (task.archived ? [] : [task.id ?? ""]));

    return coverage("clickup", request.sprintName, visibleTaskIds, request.linkedItemIds);
  }

  async addComment(request: Parameters<ITaskCommentWriter["addComment"]>[0]): Promise<boolean> {
    const connection = assertClickUp(request.connection);
    await this.postJson(
      connection,
      getCreateClickUpTaskCommentUrl(encodePathSegment(request.itemId)),
      {
        comment_text: request.markdownMessage,
        notify_all: false
      }
    );
    return true;
  }

  async pushHandoffStatus(
    request: Parameters<IHandoffStatusWriter["pushHandoffStatus"]>[0]
  ): Promise<boolean> {
    const connection = assertClickUp(request.connection);
    await this.putJson(connection, getGetClickUpTaskUrl(encodePathSegment(request.itemId)), {
      status: trustedShortProviderText(request.status)
    });
    return true;
  }

  async discoverNativeFields(
    request: DiscoverNativeFieldsRequest
  ): Promise<NativeFieldDiscovery> {
    const connection = assertClickUp(request.connection);
    const listId = clickUpListId(connection);
    const [customFields, list] = await Promise.all([
      this.getJson<ClickUpCustomFieldsResponse>(
        connection,
        getListClickUpCustomFieldsUrl(encodePathSegment(listId)),
        {},
        ClickUpCustomFieldsResponseSchema
      ),
      this.getJson<ClickUpListResponse>(
        connection,
        getGetClickUpListUrl(encodePathSegment(listId)),
        {},
        ClickUpListResponseSchema
      )
    ]);
    const fields = [
      ...(customFields.fields ?? []).flatMap(mapClickUpCustomField),
      ...clickUpBuiltInFields()
    ];

    return {
      provider: "clickup",
      fields,
      suggestedMappings: suggestNativeFieldMappings(fields),
      workflowStates: (list.statuses ?? []).flatMap(mapClickUpWorkflowState)
    };
  }

  private async getJson<TResponse>(
    connection: ClickUpConnection,
    path: string,
    query: Record<string, string>,
    schema: Schema.Schema<TResponse, any, never>
  ): Promise<TResponse> {
    return this.http.getJsonDecoded(clickUpUrl(connection, path, query), schema, {
      headers: clickUpHeaders(connection),
      ...defaultProviderRequestOptions
    });
  }

  private async postJson(
    connection: ClickUpConnection,
    path: string,
    body: unknown
  ): Promise<void> {
    return this.http.requestOk(clickUpUrl(connection, path), {
      method: "POST",
      headers: clickUpHeaders(connection),
      body,
      ...defaultProviderRequestOptions
    });
  }

  private async putJson(
    connection: ClickUpConnection,
    path: string,
    body: unknown
  ): Promise<void> {
    return this.http.requestOk(clickUpUrl(connection, path), {
      method: "PUT",
      headers: {
        ...clickUpHeaders(connection),
        "Content-Type": "application/json"
      },
      body,
      ...defaultProviderRequestOptions
    });
  }
}

const MondayHandoffStatusDataSchema = Schema.Struct({
  change_column_value: Schema.optional(
    Schema.Struct({
      id: Schema.optional(Schema.String)
    })
  )
});
type MondayHandoffStatusData = Schema.Schema.Type<typeof MondayHandoffStatusDataSchema>;
