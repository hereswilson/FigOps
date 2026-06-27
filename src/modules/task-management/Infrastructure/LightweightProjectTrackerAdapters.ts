import { Schema } from "effect";
import type { FetchLike } from "@core/http/FetchLike";
import { defaultFetch } from "@core/http/FetchLike";
import { EffectJsonHttpClient, defaultProviderRequestOptions } from "@core/http/EffectProviderHttp";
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
import { ProviderPaginationBudget } from "./ProviderPaginationBudget";
import {
  assertBasecamp,
  assertHeight,
  assertShortcut,
  assertWrike,
  basecampHeaders,
  basecampTodoListId,
  basecampUrl,
  heightHeaders,
  heightListId,
  heightUrl,
  shortcutHeaders,
  shortcutProjectId,
  shortcutUrl,
  wrikeFolderId,
  wrikeHeaders,
  wrikeUrl
} from "./LightweightProjectProviderConnections";
import {
  BasecampCommentListSchema,
  BasecampTodoListSchema,
  BasecampTodoSchema,
  HeightActivityListEnvelopeSchema,
  HeightTaskListEnvelopeSchema,
  HeightTaskSchema,
  ShortcutCommentListSchema,
  ShortcutLabelListSchema,
  ShortcutStoryListSchema,
  ShortcutStorySchema,
  ShortcutWorkflowListSchema,
  WrikeCustomFieldDefinitionEnvelopeSchema,
  WrikeTaskEnvelopeSchema
} from "./LightweightProjectProviderSchemas";
import {
  basecampNativeFields,
  coverage,
  coverageByIdentifierGroup,
  heightNativeFields,
  heightTaskIdentifiers,
  mapBasecampTodo,
  mapHeightTask,
  mapShortcutStory,
  mapShortcutWorkflowStates,
  mapWrikeCustomFieldDefinition,
  mapWrikeTask,
  shortcutNativeFields,
  wrikeBuiltInFields,
  wrikeBuiltInWorkflowStates
} from "./LightweightProjectProviderMapping";
import type {
  BasecampCommentResponse,
  BasecampConnection,
  BasecampTodoResponse,
  HeightActivityResponse,
  HeightConnection,
  HeightListEnvelope,
  HeightTaskResponse,
  ShortcutCommentResponse,
  ShortcutConnection,
  ShortcutLabelResponse,
  ShortcutStoryResponse,
  ShortcutWorkflowResponse,
  WrikeConnection,
  WrikeCustomFieldDefinitionResponse,
  WrikeEnvelope,
  WrikeTaskResponse
} from "./LightweightProjectProviderTypes";
import { trustedShortProviderText } from "./ProviderContentTrust";

export class WrikeTrackerAdapter
  implements ITaskTrackerReader, ITaskCommentWriter, IHandoffStatusWriter, INativeFieldDiscovery
{
  private readonly http: EffectJsonHttpClient;

  constructor(fetcher: FetchLike = defaultFetch) {
    this.http = new EffectJsonHttpClient(fetcher, "Wrike");
  }

  async fetchTrackedItem(request: FetchTrackedItemRequest): Promise<TrackedItem> {
    const connection = assertWrike(request.connection);
    const envelope = await this.getJson<WrikeEnvelope<WrikeTaskResponse>>(
      connection,
      `tasks/${request.itemId}`,
      {
        fields: JSON.stringify(["description", "customFields", "metadata"])
      },
      WrikeTaskEnvelopeSchema
    );
    const task = envelope.data[0];
    if (!task) {
      throw new Error(`Wrike task ${request.itemId} was not found.`);
    }

    return mapWrikeTask(task, connection);
  }

  async getSprintCoverage(request: SprintCoverageRequest): Promise<SprintCoverage> {
    const connection = assertWrike(request.connection);
    const folderId = wrikeFolderId(connection);
    const tasks: WrikeTaskResponse[] = [];
    const budget = new ProviderPaginationBudget({
      operation: "folder tasks",
      provider: "Wrike"
    });
    let nextPageToken: string | undefined;

    do {
      budget.beforeFetch();
      const envelope = await this.getJson<WrikeEnvelope<WrikeTaskResponse>>(
        connection,
        `folders/${folderId}/tasks`,
        {
          descendants: "true",
          pageSize: "1000",
          fields: JSON.stringify(["customFields"]),
          nextPageToken
        },
        WrikeTaskEnvelopeSchema
      );
      tasks.push(...envelope.data);
      nextPageToken = envelope.nextPageToken;
      budget.recordCursor(nextPageToken);
    } while (nextPageToken);

    return coverage("wrike", request.sprintName, tasks.map((task) => task.id), request.linkedItemIds);
  }

  async addComment(request: Parameters<ITaskCommentWriter["addComment"]>[0]): Promise<boolean> {
    const connection = assertWrike(request.connection);
    await this.http.requestOk(wrikeUrl(connection, `tasks/${request.itemId}/comments`, {}), {
      method: "POST",
      headers: {
        ...wrikeHeaders(connection),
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
    const connection = assertWrike(request.connection);
    const field = connection.fieldMappings?.handoffStatus;
    await this.http.requestOk(wrikeUrl(connection, `tasks/${request.itemId}`, {}), {
      method: "PUT",
      headers: {
        ...wrikeHeaders(connection),
        "Content-Type": "application/json"
      },
      body: field
        ? {
            customFields: [
              {
                id: field,
                value: trustedShortProviderText(request.status)
              }
            ]
          }
        : {
            status: trustedShortProviderText(request.status)
          },
      ...defaultProviderRequestOptions
    });

    return true;
  }

  async discoverNativeFields(
    request: DiscoverNativeFieldsRequest
  ): Promise<NativeFieldDiscovery> {
    const connection = assertWrike(request.connection);
    const envelope = await this.getJson<WrikeEnvelope<WrikeCustomFieldDefinitionResponse>>(
      connection,
      "customfields",
      {},
      WrikeCustomFieldDefinitionEnvelopeSchema
    );
    const fields = [
      ...envelope.data.flatMap(mapWrikeCustomFieldDefinition),
      ...wrikeBuiltInFields()
    ];

    return {
      provider: "wrike",
      fields,
      suggestedMappings: suggestNativeFieldMappings(fields),
      workflowStates: wrikeBuiltInWorkflowStates()
    };
  }

  private async getJson<TResponse>(
    connection: WrikeConnection,
    path: string,
    query: Record<string, string | undefined>,
    schema: Schema.Schema<TResponse, any, never>
  ): Promise<TResponse> {
    return this.http.getJsonDecoded(wrikeUrl(connection, path, query), schema, {
      headers: wrikeHeaders(connection),
      ...defaultProviderRequestOptions
    });
  }
}

export class BasecampTrackerAdapter
  implements ITaskTrackerReader, ITaskCommentWriter, IHandoffStatusWriter, INativeFieldDiscovery
{
  private readonly http: EffectJsonHttpClient;

  constructor(fetcher: FetchLike = defaultFetch) {
    this.http = new EffectJsonHttpClient(fetcher, "Basecamp");
  }

  async fetchTrackedItem(request: FetchTrackedItemRequest): Promise<TrackedItem> {
    const connection = assertBasecamp(request.connection);
    const todo = await this.getJson<BasecampTodoResponse>(
      connection,
      `todos/${request.itemId}.json`,
      {},
      BasecampTodoSchema
    );
    const comments =
      (todo.comments_count ?? 0) > 0
        ? await this.getJson<readonly BasecampCommentResponse[]>(
            connection,
            `recordings/${todo.id}/comments.json`,
            {},
            BasecampCommentListSchema
          )
        : [];

    return mapBasecampTodo(todo, comments);
  }

  async getSprintCoverage(request: SprintCoverageRequest): Promise<SprintCoverage> {
    const connection = assertBasecamp(request.connection);
    const todos = await this.getJson<readonly BasecampTodoResponse[]>(
      connection,
      `todolists/${basecampTodoListId(connection)}/todos.json`,
      {},
      BasecampTodoListSchema
    );
    const openTodoIds = todos.flatMap((todo) => (todo.completed ? [] : [String(todo.id)]));

    return coverage("basecamp", request.sprintName, openTodoIds, request.linkedItemIds);
  }

  async addComment(request: Parameters<ITaskCommentWriter["addComment"]>[0]): Promise<boolean> {
    const connection = assertBasecamp(request.connection);
    await this.postJson(connection, `recordings/${request.itemId}/comments.json`, {
      content: request.markdownMessage
    });

    return true;
  }

  async pushHandoffStatus(
    request: Parameters<IHandoffStatusWriter["pushHandoffStatus"]>[0]
  ): Promise<boolean> {
    const connection = assertBasecamp(request.connection);
    await this.putJson(connection, `todos/${request.itemId}.json`, {
      completed: isDoneStatus(request.status)
    });

    return true;
  }

  async discoverNativeFields(
    request: DiscoverNativeFieldsRequest
  ): Promise<NativeFieldDiscovery> {
    assertBasecamp(request.connection);
    const fields = basecampNativeFields();

    return {
      provider: "basecamp",
      fields,
      suggestedMappings: suggestNativeFieldMappings(fields),
      workflowStates: [
        { category: "open", name: "active" },
        { category: "done", name: "completed" }
      ]
    };
  }

  private async getJson<TResponse>(
    connection: BasecampConnection,
    path: string,
    query: Record<string, string>,
    schema: Schema.Schema<TResponse, any, never>
  ): Promise<TResponse> {
    return this.http.getJsonDecoded(basecampUrl(connection, path, query), schema, {
      headers: basecampHeaders(connection),
      ...defaultProviderRequestOptions
    });
  }

  private async postJson(
    connection: BasecampConnection,
    path: string,
    body: unknown
  ): Promise<void> {
    await this.http.requestOk(basecampUrl(connection, path), {
      method: "POST",
      headers: {
        ...basecampHeaders(connection),
        "Content-Type": "application/json"
      },
      body,
      ...defaultProviderRequestOptions
    });
  }

  private async putJson(
    connection: BasecampConnection,
    path: string,
    body: unknown
  ): Promise<void> {
    await this.http.requestOk(basecampUrl(connection, path), {
      method: "PUT",
      headers: {
        ...basecampHeaders(connection),
        "Content-Type": "application/json"
      },
      body,
      ...defaultProviderRequestOptions
    });
  }
}

export class ShortcutTrackerAdapter
  implements ITaskTrackerReader, ITaskCommentWriter, IHandoffStatusWriter, INativeFieldDiscovery
{
  private readonly http: EffectJsonHttpClient;

  constructor(fetcher: FetchLike = defaultFetch) {
    this.http = new EffectJsonHttpClient(fetcher, "Shortcut");
  }

  async fetchTrackedItem(request: FetchTrackedItemRequest): Promise<TrackedItem> {
    const connection = assertShortcut(request.connection);
    const [story, comments] = await Promise.all([
      this.getJson<ShortcutStoryResponse>(
        connection,
        `stories/${request.itemId}`,
        {},
        ShortcutStorySchema
      ),
      this.getJson<readonly ShortcutCommentResponse[]>(
        connection,
        `stories/${request.itemId}/comments`,
        {},
        ShortcutCommentListSchema
      )
    ]);

    return mapShortcutStory(story, comments);
  }

  async getSprintCoverage(request: SprintCoverageRequest): Promise<SprintCoverage> {
    const connection = assertShortcut(request.connection);
    const stories = await this.postJsonDecoded<readonly ShortcutStoryResponse[]>(
      connection,
      "stories/search",
      {
        includes_description: false,
        label_name: request.sprintName,
        ...(shortcutProjectId(connection) ? { project_id: shortcutProjectId(connection) } : {})
      },
      ShortcutStoryListSchema
    );
    const storyIds = stories.flatMap((story) => (story.archived ? [] : [String(story.id)]));

    return coverage("shortcut", request.sprintName, storyIds, request.linkedItemIds);
  }

  async addComment(request: Parameters<ITaskCommentWriter["addComment"]>[0]): Promise<boolean> {
    const connection = assertShortcut(request.connection);
    await this.postJson(connection, `stories/${request.itemId}/comments`, {
      text: request.markdownMessage
    });

    return true;
  }

  async pushHandoffStatus(
    request: Parameters<IHandoffStatusWriter["pushHandoffStatus"]>[0]
  ): Promise<boolean> {
    const connection = assertShortcut(request.connection);
    const workflowStateId = numericOrTextStatus(request.status);
    await this.putJson(connection, `stories/${request.itemId}`, {
      workflow_state_id: workflowStateId
    });

    return true;
  }

  async discoverNativeFields(
    request: DiscoverNativeFieldsRequest
  ): Promise<NativeFieldDiscovery> {
    const connection = assertShortcut(request.connection);
    const [workflows, labels] = await Promise.all([
      this.getJson<readonly ShortcutWorkflowResponse[]>(
        connection,
        "workflows",
        {},
        ShortcutWorkflowListSchema
      ),
      this.getJson<readonly ShortcutLabelResponse[]>(
        connection,
        "labels",
        {},
        ShortcutLabelListSchema
      )
    ]);
    const fields = shortcutNativeFields(labels);

    return {
      provider: "shortcut",
      fields,
      suggestedMappings: suggestNativeFieldMappings(fields),
      workflowStates: workflows.flatMap(mapShortcutWorkflowStates)
    };
  }

  private async getJson<TResponse>(
    connection: ShortcutConnection,
    path: string,
    query: Record<string, string>,
    schema: Schema.Schema<TResponse, any, never>
  ): Promise<TResponse> {
    return this.http.getJsonDecoded(shortcutUrl(connection, path, query), schema, {
      headers: shortcutHeaders(connection),
      ...defaultProviderRequestOptions
    });
  }

  private async postJsonDecoded<TResponse>(
    connection: ShortcutConnection,
    path: string,
    body: unknown,
    schema: Schema.Schema<TResponse, any, never>
  ): Promise<TResponse> {
    return this.http.getJsonDecoded(shortcutUrl(connection, path), schema, {
      method: "POST",
      headers: shortcutHeaders(connection),
      body,
      ...defaultProviderRequestOptions
    });
  }

  private async postJson(
    connection: ShortcutConnection,
    path: string,
    body: unknown
  ): Promise<void> {
    await this.http.requestOk(shortcutUrl(connection, path), {
      method: "POST",
      headers: shortcutHeaders(connection),
      body,
      ...defaultProviderRequestOptions
    });
  }

  private async putJson(
    connection: ShortcutConnection,
    path: string,
    body: unknown
  ): Promise<void> {
    await this.http.requestOk(shortcutUrl(connection, path), {
      method: "PUT",
      headers: shortcutHeaders(connection),
      body,
      ...defaultProviderRequestOptions
    });
  }
}

export class HeightTrackerAdapter
  implements ITaskTrackerReader, ITaskCommentWriter, IHandoffStatusWriter, INativeFieldDiscovery
{
  private readonly http: EffectJsonHttpClient;

  constructor(fetcher: FetchLike = defaultFetch) {
    this.http = new EffectJsonHttpClient(fetcher, "Height");
  }

  async fetchTrackedItem(request: FetchTrackedItemRequest): Promise<TrackedItem> {
    const connection = assertHeight(request.connection);
    const [task, activities] = await Promise.all([
      this.getJson<HeightTaskResponse>(
        connection,
        `tasks/${request.itemId}`,
        { include: "Lists,Status" },
        HeightTaskSchema
      ),
      this.getJson<HeightListEnvelope<HeightActivityResponse>>(
        connection,
        "activities",
        { taskId: request.itemId },
        HeightActivityListEnvelopeSchema
      )
    ]);

    return mapHeightTask(task, request.itemId, activities.list);
  }

  async getSprintCoverage(request: SprintCoverageRequest): Promise<SprintCoverage> {
    const connection = assertHeight(request.connection);
    const tasks = await this.getJson<HeightListEnvelope<HeightTaskResponse>>(
      connection,
      "tasks",
      {
        filters: JSON.stringify({
          completed: { values: [false] },
          listId: { values: [heightListId(connection)] }
        })
      },
      HeightTaskListEnvelopeSchema
    );
    const identifiers = tasks.list.flatMap((task) => (task.completed ? [] : [heightTaskIdentifiers(task)]));

    return coverageByIdentifierGroup("height", request.sprintName, identifiers, request.linkedItemIds);
  }

  async addComment(request: Parameters<ITaskCommentWriter["addComment"]>[0]): Promise<boolean> {
    const connection = assertHeight(request.connection);
    await this.postJson(connection, "activities", {
      message: request.markdownMessage,
      taskId: request.itemId,
      type: "comment"
    });

    return true;
  }

  async pushHandoffStatus(
    request: Parameters<IHandoffStatusWriter["pushHandoffStatus"]>[0]
  ): Promise<boolean> {
    const connection = assertHeight(request.connection);
    await this.patchJson(connection, `tasks/${request.itemId}`, {
      status: trustedShortProviderText(request.status)
    });

    return true;
  }

  async discoverNativeFields(
    request: DiscoverNativeFieldsRequest
  ): Promise<NativeFieldDiscovery> {
    assertHeight(request.connection);
    const fields = heightNativeFields();

    return {
      provider: "height",
      fields,
      suggestedMappings: suggestNativeFieldMappings(fields),
      workflowStates: []
    };
  }

  private async getJson<TResponse>(
    connection: HeightConnection,
    path: string,
    query: Record<string, string>,
    schema: Schema.Schema<TResponse, any, never>
  ): Promise<TResponse> {
    return this.http.getJsonDecoded(heightUrl(connection, path, query), schema, {
      headers: heightHeaders(connection),
      ...defaultProviderRequestOptions
    });
  }

  private async postJson(
    connection: HeightConnection,
    path: string,
    body: unknown
  ): Promise<void> {
    await this.http.requestOk(heightUrl(connection, path), {
      method: "POST",
      headers: heightHeaders(connection),
      body,
      ...defaultProviderRequestOptions
    });
  }

  private async patchJson(
    connection: HeightConnection,
    path: string,
    body: unknown
  ): Promise<void> {
    await this.http.requestOk(heightUrl(connection, path), {
      method: "PATCH",
      headers: heightHeaders(connection),
      body,
      ...defaultProviderRequestOptions
    });
  }
}

const isDoneStatus = (status: string): boolean => {
  const normalized = status.trim().toLowerCase();
  return normalized === "completed" || normalized === "complete" || normalized === "done";
};

const numericOrTextStatus = (status: string): number | string => {
  const sanitized = trustedShortProviderText(status);
  const numeric = Number(sanitized);
  return Number.isFinite(numeric) && sanitized.trim().length > 0 ? numeric : sanitized;
};
