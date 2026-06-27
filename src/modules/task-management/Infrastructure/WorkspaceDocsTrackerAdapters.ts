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
import {
  type DiscoverNativeFieldsRequest,
  type INativeFieldDiscovery,
  type NativeFieldDescriptor,
  type NativeFieldDiscovery,
  type NativeWorkflowState,
  suggestNativeFieldMappings,
  suggestNativeFieldMappingsWithFallbacks
} from "../Domain/NativeFieldDiscovery";
import {
  createDefaultCapabilities,
  type SprintCoverage,
  type TrackerComment,
  type TrackedItem
} from "../Domain/TrackedItem";
import type { ExternalTrackerConnection, TrackerConnection } from "../Domain/TrackerConnection";
import { ProviderPaginationBudget } from "./ProviderPaginationBudget";
import {
  trustedProviderBaseUrl,
  trustedProviderLinks,
  trustedProviderText,
  trustedShortProviderText
} from "./ProviderContentTrust";
import { calculateSprintCoverage } from "./SprintCoverageCalculator";

type NotionConnection = ExternalTrackerConnection & { readonly provider: "notion" };
type CodaConnection = ExternalTrackerConnection & { readonly provider: "coda" };

interface NotionPageResponse {
  readonly id: string;
  readonly url?: string;
  readonly properties?: Record<string, unknown>;
}

interface NotionCommentResponse {
  readonly id?: string;
  readonly created_time?: string;
  readonly rich_text?: readonly { readonly plain_text?: string }[];
  readonly created_by?: {
    readonly name?: string;
  };
}

interface CodaRowResponse {
  readonly id: string;
  readonly name?: string;
  readonly browserLink?: string;
  readonly values?: Record<string, unknown>;
}

interface CodaColumnResponse {
  readonly id: string;
  readonly name: string;
  readonly display?: boolean;
  readonly calculated?: boolean;
  readonly format?: Record<string, unknown>;
}

const UnknownRecordSchema = Schema.Record({ key: Schema.String, value: Schema.Unknown });

const NotionPageResponseSchema = Schema.Struct({
  id: Schema.String,
  url: Schema.optional(Schema.String),
  properties: Schema.optional(UnknownRecordSchema)
});
type NotionPageDto = Schema.Schema.Type<typeof NotionPageResponseSchema>;

const NotionCommentResponseSchema = Schema.Struct({
  id: Schema.optional(Schema.String),
  created_time: Schema.optional(Schema.String),
  rich_text: Schema.optional(
    Schema.Array(
      Schema.Struct({
        plain_text: Schema.optional(Schema.String)
      })
    )
  ),
  created_by: Schema.optional(
    Schema.Struct({
      name: Schema.optional(Schema.String)
    })
  )
});

const NotionCommentListSchema = Schema.Struct({
  results: Schema.optional(Schema.Array(NotionCommentResponseSchema)),
  has_more: Schema.optional(Schema.Boolean),
  next_cursor: Schema.optional(Schema.Union(Schema.String, Schema.Null))
});
type NotionCommentList = Schema.Schema.Type<typeof NotionCommentListSchema>;

const NotionPageListSchema = Schema.Struct({
  results: Schema.optional(Schema.Array(NotionPageResponseSchema)),
  has_more: Schema.optional(Schema.Boolean),
  next_cursor: Schema.optional(Schema.Union(Schema.String, Schema.Null))
});
type NotionPageList = Schema.Schema.Type<typeof NotionPageListSchema>;

const CodaRowResponseSchema = Schema.Struct({
  id: Schema.String,
  name: Schema.optional(Schema.String),
  browserLink: Schema.optional(Schema.String),
  values: Schema.optional(UnknownRecordSchema)
});
type CodaRowDto = Schema.Schema.Type<typeof CodaRowResponseSchema>;

const CodaRowListSchema = Schema.Struct({
  items: Schema.optional(Schema.Array(CodaRowResponseSchema)),
  nextPageToken: Schema.optional(Schema.String)
});
type CodaRowList = Schema.Schema.Type<typeof CodaRowListSchema>;

const NotionDataSourceSchema = Schema.Struct({
  id: Schema.String,
  properties: Schema.optional(UnknownRecordSchema)
});

const CodaColumnResponseSchema = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  display: Schema.optional(Schema.Boolean),
  calculated: Schema.optional(Schema.Boolean),
  format: Schema.optional(UnknownRecordSchema)
});

const CodaColumnListSchema = Schema.Struct({
  items: Schema.optional(Schema.Array(CodaColumnResponseSchema)),
  nextPageToken: Schema.optional(Schema.String)
});
type CodaColumnList = Schema.Schema.Type<typeof CodaColumnListSchema>;

export class NotionTrackerAdapter
  implements ITaskTrackerReader, ITaskCommentWriter, IHandoffStatusWriter, INativeFieldDiscovery
{
  private readonly http: EffectJsonHttpClient;

  constructor(fetcher: FetchLike = defaultFetch) {
    this.http = new EffectJsonHttpClient(fetcher, "Notion");
  }

  async discoverNativeFields(request: DiscoverNativeFieldsRequest): Promise<NativeFieldDiscovery> {
    const connection = assertNotion(request.connection);
    const dataSource = await this.getJson(
      connection,
      `data_sources/${encodePathSegment(notionDataSourceId(connection))}`,
      {},
      NotionDataSourceSchema
    );
    const fields = mapNotionNativeFields(dataSource.properties ?? {});

    return {
      fields,
      provider: "notion",
      suggestedMappings: suggestNativeFieldMappingsWithFallbacks(fields, {
        handoffStatus: ["handoff status", "status", "state"]
      }),
      workflowStates: mapNotionWorkflowStates(dataSource.properties ?? {})
    };
  }

  async fetchTrackedItem(request: FetchTrackedItemRequest): Promise<TrackedItem> {
    const connection = assertNotion(request.connection);
    const [page, comments] = await Promise.all([
      this.getJson(connection, `pages/${encodePathSegment(request.itemId)}`, {}, NotionPageResponseSchema),
      this.getComments(connection, request.itemId)
    ]);

    return mapNotionPage(connection, page, request.itemId, comments);
  }

  async getSprintCoverage(request: SprintCoverageRequest): Promise<SprintCoverage> {
    const connection = assertNotion(request.connection);
    const pages: NotionPageDto[] = [];
    const budget = new ProviderPaginationBudget({
      operation: "data source query",
      provider: "Notion"
    });
    let cursor: string | null = null;

    do {
      budget.beforeFetch();
      const response: NotionPageList = await this.postJson<NotionPageList>(
        connection,
        `data_sources/${encodePathSegment(notionDataSourceId(connection))}/query`,
        {
          page_size: 100,
          ...(cursor ? { start_cursor: cursor } : {}),
          filter: {
            property: connection.fieldMappings?.sprint ?? "Sprint",
            rich_text: { equals: request.sprintName }
          }
        },
        NotionPageListSchema
      );
      pages.push(...(response.results ?? []));
      cursor = response.has_more ? response.next_cursor ?? null : null;
      budget.recordCursor(cursor);
    } while (cursor);

    const ids = pages.map((page) => page.id);
    return coverage("notion", request.sprintName, ids, request.linkedItemIds);
  }

  async addComment(request: Parameters<ITaskCommentWriter["addComment"]>[0]): Promise<boolean> {
    const connection = assertNotion(request.connection);
    await this.http.requestOk(`${notionApiBaseUrl(connection)}/comments`, {
      method: "POST",
      headers: notionHeaders(connection),
      body: {
        parent: { page_id: request.itemId },
        rich_text: [{ text: { content: request.markdownMessage } }]
      },
      ...defaultProviderRequestOptions
    });

    return true;
  }

  async pushHandoffStatus(
    request: Parameters<IHandoffStatusWriter["pushHandoffStatus"]>[0]
  ): Promise<boolean> {
    const connection = assertNotion(request.connection);
    const property = connection.fieldMappings?.handoffStatus ?? "Status";
    await this.http.requestOk(
      notionUrl(connection, `pages/${encodePathSegment(request.itemId)}`),
      {
        method: "PATCH",
        headers: notionHeaders(connection),
        body: {
          properties: {
            [property]: {
              status: {
                name: trustedShortProviderText(request.status)
              }
            }
          }
        },
        ...defaultProviderRequestOptions
      }
    );

    return true;
  }

  private async getComments(
    connection: NotionConnection,
    pageId: string
  ): Promise<readonly TrackerComment[]> {
    const comments: TrackerComment[] = [];
    const budget = new ProviderPaginationBudget({
      operation: "comments",
      provider: "Notion"
    });
    let cursor: string | null = null;

    do {
      budget.beforeFetch();
      const response: NotionCommentList = await this.getJson<NotionCommentList>(
        connection,
        "comments",
        {
          block_id: pageId,
          page_size: "100",
          ...(cursor ? { start_cursor: cursor } : {})
        },
        NotionCommentListSchema
      );
      comments.push(...(response.results ?? []).map(mapNotionComment));
      cursor = response.has_more ? response.next_cursor ?? null : null;
      budget.recordCursor(cursor);
    } while (cursor);

    return comments;
  }

  private async getJson<TResponse>(
    connection: NotionConnection,
    path: string,
    query: Record<string, string>,
    schema: Schema.Schema<TResponse, any, never>
  ): Promise<TResponse> {
    return this.http.getJsonDecoded(notionUrl(connection, path, query), schema, {
      headers: notionHeaders(connection),
      ...defaultProviderRequestOptions
    });
  }

  private async postJson<TResponse>(
    connection: NotionConnection,
    path: string,
    body: unknown,
    schema: Schema.Schema<TResponse, any, never>
  ): Promise<TResponse> {
    return this.http.getJsonDecoded(notionUrl(connection, path), schema, {
      method: "POST",
      headers: notionHeaders(connection),
      body,
      ...defaultProviderRequestOptions
    });
  }
}

export class CodaTrackerAdapter
  implements ITaskTrackerReader, ITaskCommentWriter, IHandoffStatusWriter, INativeFieldDiscovery
{
  private readonly http: EffectJsonHttpClient;

  constructor(fetcher: FetchLike = defaultFetch) {
    this.http = new EffectJsonHttpClient(fetcher, "Coda");
  }

  async discoverNativeFields(request: DiscoverNativeFieldsRequest): Promise<NativeFieldDiscovery> {
    const connection = assertCoda(request.connection);
    const columns = await this.getColumnPages(connection);
    const fields = mapCodaNativeFields(columns);

    return {
      fields,
      provider: "coda",
      suggestedMappings: suggestNativeFieldMappings(fields),
      workflowStates: mapCodaWorkflowStates(columns)
    };
  }

  async fetchTrackedItem(request: FetchTrackedItemRequest): Promise<TrackedItem> {
    const connection = assertCoda(request.connection);
    const row = await this.getJson(
      connection,
      `docs/${encodePathSegment(codaDocId(connection))}/tables/${encodePathSegment(codaTableId(connection))}/rows/${encodePathSegment(request.itemId)}`,
      { useColumnNames: "true" },
      CodaRowResponseSchema
    );

    return mapCodaRow(row, request.itemId);
  }

  async getSprintCoverage(request: SprintCoverageRequest): Promise<SprintCoverage> {
    const connection = assertCoda(request.connection);
    const rows: CodaRowDto[] = [];
    const budget = new ProviderPaginationBudget({
      operation: "row list",
      provider: "Coda"
    });
    let pageToken: string | undefined;

    do {
      budget.beforeFetch();
      const response = await this.getJson<CodaRowList>(
        connection,
        `docs/${encodePathSegment(codaDocId(connection))}/tables/${encodePathSegment(codaTableId(connection))}/rows`,
        {
          limit: "100",
          useColumnNames: "true",
          ...(pageToken ? { pageToken } : {})
        },
        CodaRowListSchema
      );
      rows.push(...(response.items ?? []));
      pageToken = response.nextPageToken;
      budget.recordCursor(pageToken);
    } while (pageToken);

    const sprintRows = rows.filter((row) => fieldValueText(row.values?.Sprint) === request.sprintName);
    return coverage("coda", request.sprintName, sprintRows.map((row) => row.id), request.linkedItemIds);
  }

  async addComment(request: Parameters<ITaskCommentWriter["addComment"]>[0]): Promise<boolean> {
    const connection = assertCoda(request.connection);
    await this.http.requestOk(codaRowPath(connection, request.itemId, "comments"), {
      method: "POST",
      headers: {
        ...codaHeaders(connection),
        "Content-Type": "application/json"
      },
      body: {
        content: request.markdownMessage
      },
      ...defaultProviderRequestOptions
    });

    return true;
  }

  async pushHandoffStatus(
    request: Parameters<IHandoffStatusWriter["pushHandoffStatus"]>[0]
  ): Promise<boolean> {
    const connection = assertCoda(request.connection);
    const column = connection.fieldMappings?.handoffStatus ?? "Status";
    await this.http.requestOk(codaRowPath(connection, request.itemId), {
      method: "PUT",
      headers: {
        ...codaHeaders(connection),
        "Content-Type": "application/json"
      },
      body: {
        row: {
          cells: [
            {
              column,
              value: trustedShortProviderText(request.status)
            }
          ]
        }
      },
      ...defaultProviderRequestOptions
    });

    return true;
  }

  private async getColumnPages(connection: CodaConnection): Promise<readonly CodaColumnResponse[]> {
    const columns: CodaColumnResponse[] = [];
    const budget = new ProviderPaginationBudget({
      operation: "column list",
      provider: "Coda"
    });
    let pageToken: string | undefined;

    do {
      budget.beforeFetch();
      const response = await this.getJson<CodaColumnList>(
        connection,
        `docs/${encodePathSegment(codaDocId(connection))}/tables/${encodePathSegment(codaTableId(connection))}/columns`,
        {
          limit: "100",
          visibleOnly: "true",
          ...(pageToken ? { pageToken } : {})
        },
        CodaColumnListSchema
      );
      columns.push(...(response.items ?? []));
      pageToken = response.nextPageToken;
      budget.recordCursor(pageToken);
    } while (pageToken);

    return columns;
  }

  private async getJson<TResponse>(
    connection: CodaConnection,
    path: string,
    query: Record<string, string>,
    schema: Schema.Schema<TResponse, any, never>
  ): Promise<TResponse> {
    return this.http.getJsonDecoded(codaUrl(connection, path, query), schema, {
      headers: codaHeaders(connection),
      ...defaultProviderRequestOptions
    });
  }
}

const assertNotion = (connection: TrackerConnection): NotionConnection => {
  if (connection.provider !== "notion") {
    throw new Error("NotionTrackerAdapter received a non-Notion connection.");
  }

  return connection as NotionConnection;
};

const assertCoda = (connection: TrackerConnection): CodaConnection => {
  if (connection.provider !== "coda") {
    throw new Error("CodaTrackerAdapter received a non-Coda connection.");
  }

  return connection as CodaConnection;
};

const mapNotionNativeFields = (
  properties: Record<string, unknown>
): readonly NativeFieldDescriptor[] =>
  Object.entries(properties).map(([propertyName, property]) => {
    const propertyRecord = toRecord(property);
    const id = asString(propertyRecord.id) ?? propertyName;
    const type = asString(propertyRecord.type) ?? "unknown";
    const allowedValues = notionPropertyOptionLabels(propertyRecord, type);

    return {
      ...(allowedValues.length > 0 ? { allowedValues } : {}),
      custom: true,
      id,
      name: asString(propertyRecord.name) ?? propertyName,
      type
    };
  });

const mapNotionWorkflowStates = (
  properties: Record<string, unknown>
): readonly NativeWorkflowState[] =>
  Object.entries(properties).flatMap(([propertyName, property]) => {
    const propertyRecord = toRecord(property);
    const type = asString(propertyRecord.type) ?? "";
    const name = asString(propertyRecord.name) ?? propertyName;
    if (type !== "status" && !isStatusLike(name)) {
      return [];
    }

    return notionPropertyOptions(propertyRecord, type).flatMap((option) => {
      const optionName = asString(option.name);
      if (!optionName) {
        return [];
      }

      return [
        {
          category: name,
          ...(asString(option.color) ? { color: asString(option.color) } : {}),
          ...(asString(option.id) ? { id: asString(option.id) } : {}),
          name: optionName
        }
      ];
    });
  });

const mapCodaNativeFields = (
  columns: readonly CodaColumnResponse[]
): readonly NativeFieldDescriptor[] =>
  columns.map((column) => {
    const type = codaColumnType(column);
    const allowedValues = codaColumnOptionLabels(column);

    return {
      ...(allowedValues.length > 0 ? { allowedValues } : {}),
      custom: true,
      id: column.id,
      name: column.name,
      ...(column.calculated ? { readOnly: true } : {}),
      type
    };
  });

const mapCodaWorkflowStates = (
  columns: readonly CodaColumnResponse[]
): readonly NativeWorkflowState[] =>
  columns.flatMap((column) => {
    if (!isStatusLike(column.name)) {
      return [];
    }

    return codaColumnOptions(column).flatMap((option) => {
      const optionName = asString(option.name) ?? fieldValueText(option);
      if (!optionName) {
        return [];
      }

      return [
        {
          category: column.name,
          ...(asString(option.id) ? { id: asString(option.id) } : {}),
          name: optionName
        }
      ];
    });
  });

const mapNotionPage = (
  connection: NotionConnection,
  page: NotionPageResponse,
  fallbackId: string,
  comments: readonly TrackerComment[]
): TrackedItem => {
  const title = trustedShortProviderText(
    notionPropertyText(page.properties, "Name") ?? notionPropertyText(page.properties, "Title") ?? fallbackId
  );
  const description = trustedOptionalProviderText(
    notionPropertyText(page.properties, connection.fieldMappings?.acceptanceCriteria ?? "") ??
    notionPropertyText(page.properties, "Acceptance Criteria") ??
    notionPropertyText(page.properties, "Description")
  );
  const sprint = trustedOptionalShortProviderText(notionPropertyText(page.properties, "Sprint"));

  return {
    provider: "notion",
    id: page.id,
    key: page.id,
    title,
    state: trustedShortProviderText(notionPropertyText(page.properties, "Status") ?? ""),
    description,
    ...(description ? { acceptanceCriteria: { format: "plain" as const, content: description } } : {}),
    ...(sprint ? { sprint } : {}),
    comments,
    pullRequests: [],
    commits: [],
    branches: [],
    links: trustedProviderLinks([page.url], notionPageLinkTrustPolicy),
    capabilities: createDefaultCapabilities({
      canWriteComments: true,
      canPushDesignSpec: true,
      canPushHandoffStatus: true
    })
  };
};

const mapNotionComment = (comment: NotionCommentResponse): TrackerComment => ({
  id: comment.id ?? "",
  author: trustedOptionalShortProviderText(comment.created_by?.name),
  body: trustedProviderText(comment.rich_text?.map((text) => text.plain_text ?? "").join("") ?? ""),
  ...(comment.created_time ? { createdAt: trustedShortProviderText(comment.created_time) } : {})
});

const mapCodaRow = (row: CodaRowResponse, fallbackId: string): TrackedItem => {
  const title = trustedShortProviderText(
    fieldValueText(row.values?.Name) ?? fieldValueText(row.values?.Title) ?? row.name ?? fallbackId
  );
  const description = trustedOptionalProviderText(
    fieldValueText(row.values?.["Acceptance Criteria"]) ?? fieldValueText(row.values?.Description)
  );
  const sprint = trustedOptionalShortProviderText(fieldValueText(row.values?.Sprint));

  return {
    provider: "coda",
    id: row.id,
    key: row.id,
    title,
    state: trustedShortProviderText(fieldValueText(row.values?.Status) ?? ""),
    description,
    ...(description ? { acceptanceCriteria: { format: "plain" as const, content: description } } : {}),
    ...(sprint ? { sprint } : {}),
    comments: [],
    pullRequests: [],
    commits: [],
    branches: [],
    links: trustedProviderLinks([row.browserLink], codaLinkTrustPolicy),
    capabilities: createDefaultCapabilities({
      canWriteComments: true,
      canPushDesignSpec: true,
      canPushHandoffStatus: true
    })
  };
};

const notionPageLinkTrustPolicy = {
  allowedHosts: ["notion.so", "www.notion.so", "*.notion.site"],
  providerName: "Notion"
} as const;

const codaLinkTrustPolicy = {
  allowedHosts: ["coda.io", "www.coda.io"],
  providerName: "Coda"
} as const;

const trustedOptionalProviderText = (value: string | null | undefined): string | undefined =>
  value === undefined || value === null ? undefined : trustedProviderText(value);

const trustedOptionalShortProviderText = (value: string | null | undefined): string | undefined =>
  value === undefined || value === null ? undefined : trustedShortProviderText(value);

const notionPropertyText = (
  properties: Record<string, unknown> | undefined,
  propertyName: string
): string | undefined => {
  if (!properties || !propertyName) {
    return undefined;
  }

  return fieldValueText(properties[propertyName]);
};

const fieldValueText = (value: unknown): string | undefined => {
  if (typeof value === "string") {
    return emptyToUndefined(value);
  }
  if (Array.isArray(value)) {
    return emptyToUndefined(value.flatMap((entry) => fieldValueText(entry) ?? []).join(", "));
  }
  if (!value || typeof value !== "object") {
    return undefined;
  }

  const record = value as Record<string, unknown>;
  const richText = record.rich_text ?? record.title;
  if (Array.isArray(richText)) {
    return emptyToUndefined(
      richText
        .flatMap((entry) =>
          typeof entry === "object" && entry !== null
            ? [String((entry as Record<string, unknown>).plain_text ?? "")]
            : []
        )
        .join("")
    );
  }

  const nestedOption = fieldValueText(record.select) ?? fieldValueText(record.status);
  if (nestedOption) {
    return nestedOption;
  }

  return (
    asString(record.name) ??
    asString(record.plain_text) ??
    asString(record.text) ??
    asString(record.display)
  );
};

const toRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

const notionPropertyOptionLabels = (
  property: Record<string, unknown>,
  type: string
): readonly string[] => notionPropertyOptions(property, type).flatMap((option) => {
  const name = asString(option.name);
  return name ? [name] : [];
});

const notionPropertyOptions = (
  property: Record<string, unknown>,
  type: string
): readonly Record<string, unknown>[] => {
  const typedProperty = toRecord(property[type]);
  const options = typedProperty.options;
  return Array.isArray(options) ? options.flatMap(recordOption) : [];
};

const codaColumnType = (column: CodaColumnResponse): string =>
  asString(column.format?.type) ?? "unknown";

const codaColumnOptionLabels = (column: CodaColumnResponse): readonly string[] =>
  codaColumnOptions(column).flatMap((option) => {
    const name = asString(option.name) ?? fieldValueText(option);
    return name ? [name] : [];
  });

const codaColumnOptions = (column: CodaColumnResponse): readonly Record<string, unknown>[] => {
  const options = column.format?.options;
  return Array.isArray(options) ? options.flatMap(recordOption) : [];
};

const recordOption = (value: unknown): readonly Record<string, unknown>[] =>
  typeof value === "string"
    ? [{ name: value }]
    : value && typeof value === "object" && !Array.isArray(value)
      ? [value as Record<string, unknown>]
      : [];

const isStatusLike = (value: string | undefined): boolean => {
  const lower = value?.toLowerCase() ?? "";
  return lower.includes("status") || lower.includes("state") || lower.includes("handoff");
};

const notionHeaders = (connection: NotionConnection): Record<string, string> => ({
  Accept: "application/json",
  "Content-Type": "application/json",
  "Notion-Version": connection.profile.apiVersion ?? "2026-03-11",
  ...(connection.profile.token ? { Authorization: `Bearer ${connection.profile.token}` } : {})
});

const notionUrl = (
  connection: NotionConnection,
  path: string,
  query: Record<string, string> = {}
): string => {
  const params = new URLSearchParams(query);
  const queryString = params.toString();
  return `${notionApiBaseUrl(connection)}/${path}${queryString ? `?${queryString}` : ""}`;
};

const notionApiBaseUrl = (connection: NotionConnection): string => {
  const defaultBaseUrl = connection.profile.baseUrl ?? "https://api.notion.com/v1";
  const baseUrl = trustedProviderBaseUrl(connection.profile.baseUrl, {
    allowedHosts: [configuredHost(defaultBaseUrl)],
    defaultBaseUrl,
    providerName: "Notion"
  });
  return baseUrl.endsWith("/v1") ? baseUrl : `${baseUrl}/v1`;
};

const notionDataSourceId = (connection: NotionConnection): string => {
  const dataSourceId = connection.profile.repository ?? connection.profile.project;
  if (!dataSourceId) {
    throw new Error("Notion data source ID must be configured as repository or project.");
  }

  return dataSourceId;
};

const codaHeaders = (connection: CodaConnection): Record<string, string> => ({
  Accept: "application/json",
  ...(connection.profile.token ? { Authorization: `Bearer ${connection.profile.token}` } : {})
});

const codaUrl = (
  connection: CodaConnection,
  path: string,
  query: Record<string, string> = {}
): string => {
  const params = new URLSearchParams(query);
  const queryString = params.toString();
  return `${codaApiBaseUrl(connection)}/${path}${queryString ? `?${queryString}` : ""}`;
};

const codaApiBaseUrl = (connection: CodaConnection): string => {
  const defaultBaseUrl = connection.profile.baseUrl ?? "https://coda.io/apis/v1";
  const baseUrl = trustedProviderBaseUrl(connection.profile.baseUrl, {
    allowedHosts: [configuredHost(defaultBaseUrl)],
    defaultBaseUrl,
    providerName: "Coda"
  });
  return baseUrl.endsWith("/apis/v1") ? baseUrl : `${baseUrl}/apis/v1`;
};

const configuredHost = (value: string): string => {
  try {
    return new URL(value).hostname;
  } catch {
    return "";
  }
};

const codaDocId = (connection: CodaConnection): string => {
  const docId = connection.profile.project;
  if (!docId) {
    throw new Error("Coda doc ID must be configured as project.");
  }

  return docId;
};

const codaTableId = (connection: CodaConnection): string => {
  const tableId = connection.profile.repository;
  if (!tableId) {
    throw new Error("Coda table ID must be configured as repository.");
  }

  return tableId;
};

const codaRowPath = (
  connection: CodaConnection,
  rowId: string,
  suffix?: string
): string =>
  codaUrl(
    connection,
    `docs/${encodePathSegment(codaDocId(connection))}/tables/${encodePathSegment(codaTableId(connection))}/rows/${encodePathSegment(rowId)}${suffix ? `/${suffix}` : ""}`
  );

const coverage = (
  provider: TrackedItem["provider"],
  sprintName: string,
  ids: readonly string[],
  linkedItemIds: readonly string[]
): SprintCoverage => calculateSprintCoverage(provider, sprintName, ids, linkedItemIds);

const asString = (value: unknown): string | undefined =>
  typeof value === "string" ? emptyToUndefined(value) : undefined;

const emptyToUndefined = (value: string): string | undefined => {
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
};

const encodePathSegment = (value: string): string => encodeURIComponent(value);
