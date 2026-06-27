import { Schema } from "effect";
import type { FetchLike } from "@core/http/FetchLike";
import { defaultFetch } from "@core/http/FetchLike";
import { EffectJsonHttpClient, defaultProviderRequestOptions } from "@core/http/EffectProviderHttp";
import { dynamicAllowedHosts } from "@core/platform/ProviderEndpointTrust";
import type { ReadonlyApiDto } from "@core/types/ReadonlyApiDto";
import type {
  JiraCommentsDto as JiraCloudCommentsDto,
  JiraCreateMetaFieldDto as JiraCloudCreateMetaFieldDto,
  JiraFieldDto as JiraCloudFieldDto,
  JiraIssueDto as JiraCloudIssueDto,
  JiraTransitionDto as JiraCloudTransitionDto
} from "@generated/openapi/jira-cloud-issues";
import type {
  JiraCommentsDto as JiraDataCenterCommentsDto,
  JiraCreateMetaFieldDto as JiraDataCenterCreateMetaFieldDto,
  JiraFieldDto as JiraDataCenterFieldDto,
  JiraIssueDto as JiraDataCenterIssueDto,
  JiraTransitionDto as JiraDataCenterTransitionDto
} from "@generated/openapi/jira-data-center-issues";
import type {
  FetchTrackedItemRequest,
  ISourceControlReader,
  ITaskTrackerReader,
  ITaskTrackerWriter,
  SprintCoverageRequest
} from "../Domain/TaskPorts";
import {
  type DiscoverNativeFieldsRequest,
  type INativeFieldDiscovery,
  type NativeFieldDescriptor,
  type NativeFieldDiscovery,
  type NativeWorkflowState,
  suggestNativeFieldMappings
} from "../Domain/NativeFieldDiscovery";
import {
  createDefaultCapabilities,
  type BranchLink,
  type SprintCoverage,
  type TrackerComment,
  type TrackedItem
} from "../Domain/TrackedItem";
import type { JiraCloudConnection, JiraDataCenterConnection, TrackerConnection } from "../Domain/TrackerConnection";
import {
  trustedProviderBaseUrl,
  trustedProviderLinks,
  trustedProviderText,
  trustedShortProviderText
} from "./ProviderContentTrust";
import { ProviderPaginationBudget } from "./ProviderPaginationBudget";
import { calculateSprintCoverage } from "./SprintCoverageCalculator";

type JiraIssueResponse = ReadonlyApiDto<JiraCloudIssueDto & JiraDataCenterIssueDto>;
type JiraCommentsResponse = ReadonlyApiDto<JiraCloudCommentsDto & JiraDataCenterCommentsDto>;

const UnknownRecordSchema = Schema.Record({ key: Schema.String, value: Schema.Unknown });

const JiraIssueResponseSchema = Schema.Struct({
  id: Schema.String,
  key: Schema.String,
  fields: Schema.optional(UnknownRecordSchema)
});

const JiraSearchResponseSchema = Schema.Struct({
  total: Schema.optional(Schema.Number),
  issues: Schema.optional(Schema.Array(JiraIssueResponseSchema))
});

const JiraCommentResponseSchema = Schema.Struct({
  id: Schema.String,
  body: Schema.optional(Schema.Unknown),
  created: Schema.optional(Schema.String),
  author: Schema.optional(
    Schema.Struct({
      displayName: Schema.optional(Schema.String),
      name: Schema.optional(Schema.String),
      emailAddress: Schema.optional(Schema.String)
    })
  )
});

const JiraCommentsResponseSchema = Schema.Struct({
  comments: Schema.optional(Schema.Array(JiraCommentResponseSchema))
});

const JiraFieldSchema = Schema.Struct({
  id: Schema.String,
  key: Schema.optional(Schema.String),
  name: Schema.String,
  custom: Schema.optional(Schema.Boolean),
  schema: Schema.optional(
    Schema.Struct({
      type: Schema.optional(Schema.String),
      items: Schema.optional(Schema.String),
      custom: Schema.optional(Schema.String)
    })
  )
});

const JiraFieldsResponseSchema = Schema.Array(JiraFieldSchema);

const JiraAllowedValueSchema = Schema.Struct({
  id: Schema.optional(Schema.Union(Schema.String, Schema.Number)),
  name: Schema.optional(Schema.String),
  value: Schema.optional(Schema.String)
});

const JiraCreateMetaFieldSchema = Schema.Struct({
  required: Schema.optional(Schema.Boolean),
  allowedValues: Schema.optional(Schema.Array(JiraAllowedValueSchema))
});

const JiraCreateMetaFieldsResponseSchema = Schema.Struct({
  fields: Schema.optional(
    Schema.Record({ key: Schema.String, value: JiraCreateMetaFieldSchema })
  )
});

const JiraTransitionSchema = Schema.Struct({
  id: Schema.optional(Schema.String),
  name: Schema.optional(Schema.String),
  to: Schema.optional(
    Schema.Struct({
      name: Schema.optional(Schema.String),
      statusCategory: Schema.optional(
        Schema.Struct({
          key: Schema.optional(Schema.String),
          name: Schema.optional(Schema.String)
        })
      )
    })
  )
});

const JiraTransitionsResponseSchema = Schema.Struct({
  transitions: Schema.optional(Schema.Array(JiraTransitionSchema))
});

export class JiraCloudTrackerAdapter
  implements ITaskTrackerReader, ITaskTrackerWriter, ISourceControlReader, INativeFieldDiscovery
{
  private readonly http: EffectJsonHttpClient;

  constructor(fetcher: FetchLike = defaultFetch) {
    this.http = new EffectJsonHttpClient(fetcher, "Jira Cloud");
  }

  async discoverNativeFields(request: DiscoverNativeFieldsRequest): Promise<NativeFieldDiscovery> {
    const connection = assertJiraCloud(request.connection);
    const baseUrl = jiraCloudBaseUrl(connection);
    return discoverJiraNativeFields({
      apiPrefix: "/rest/api/3",
      baseUrl,
      headers: jiraCloudHeaders(connection),
      http: this.http,
      provider: "jira-cloud",
      request
    });
  }

  async fetchTrackedItem(request: FetchTrackedItemRequest): Promise<TrackedItem> {
    const connection = assertJiraCloud(request.connection);
    const baseUrl = jiraCloudBaseUrl(connection);
    const url = `${baseUrl}/rest/api/3/issue/${encodeURIComponent(
      request.itemId
    )}?fields=*all`;
    const [issue, comments] = await Promise.all([
      this.getJson(url, jiraCloudHeaders(connection), JiraIssueResponseSchema),
      this.getComments(connection, request.itemId)
    ]);
    return mapJiraIssue(
      issue,
      "jira-cloud",
      connection.fieldMappings,
      comments,
      `${baseUrl}/browse/${issue.key}`,
      jiraAllowedHosts(baseUrl)
    );
  }

  async getSprintCoverage(request: SprintCoverageRequest): Promise<SprintCoverage> {
    const connection = assertJiraCloud(request.connection);
    const baseUrl = jiraCloudBaseUrl(connection);
    return getJiraSprintCoverage({
      baseUrl,
      apiPrefix: "/rest/api/3",
      headers: jiraCloudHeaders(connection),
      sprintName: request.sprintName,
      linkedItemIds: request.linkedItemIds,
      http: this.http,
      provider: "jira-cloud"
    });
  }

  async addComment(request: Parameters<ITaskTrackerWriter["addComment"]>[0]): Promise<boolean> {
    const connection = assertJiraCloud(request.connection);
    const baseUrl = jiraCloudBaseUrl(connection);
    await this.postJson(
      `${baseUrl}/rest/api/3/issue/${encodeURIComponent(
        request.itemId
      )}/comment`,
      jiraCloudHeaders(connection),
      { body: toJiraCloudAdf(request.markdownMessage) }
    );
    return true;
  }

  async pushHandoffStatus(
    request: Parameters<ITaskTrackerWriter["pushHandoffStatus"]>[0]
  ): Promise<boolean> {
    const connection = assertJiraCloud(request.connection);
    const baseUrl = jiraCloudBaseUrl(connection);
    const field = connection.fieldMappings?.handoffStatus;
    if (!field) throw new Error("No Jira Cloud handoff status field is configured.");
    await this.putJson(
      `${baseUrl}/rest/api/3/issue/${encodeURIComponent(request.itemId)}`,
      jiraCloudHeaders(connection),
      { fields: { [field]: request.status } }
    );
    return true;
  }

  async pushDesignSpec(
    request: Parameters<ITaskTrackerWriter["pushDesignSpec"]>[0]
  ): Promise<boolean> {
    const connection = assertJiraCloud(request.connection);
    const baseUrl = jiraCloudBaseUrl(connection);
    const field = connection.fieldMappings?.designSpec;
    if (!field) throw new Error("No Jira Cloud design spec field is configured.");
    await this.putJson(
      `${baseUrl}/rest/api/3/issue/${encodeURIComponent(request.itemId)}`,
      jiraCloudHeaders(connection),
      {
        fields: {
          [field]: `${request.markdownSpec}\n\n${JSON.stringify(request.designTokens, null, 2)}`
        }
      }
    );
    return true;
  }

  async getDevelopmentFeed(request: Parameters<ISourceControlReader["getDevelopmentFeed"]>[0]) {
    return {
      itemId: request.itemId,
      pullRequests: [],
      commits: [],
      branches: []
    };
  }

  async linkBranch(request: Parameters<ISourceControlReader["linkBranch"]>[0]): Promise<BranchLink> {
    return { name: request.branchName };
  }

  private async getJson<TResponse>(
    url: string,
    headers: Record<string, string>,
    schema: Schema.Schema<TResponse, any, never>
  ): Promise<TResponse> {
    return this.http.getJsonDecoded(url, schema, {
      headers,
      ...defaultProviderRequestOptions
    });
  }

  private async postJson(url: string, headers: Record<string, string>, body: unknown) {
    return this.http.requestOk(url, {
      method: "POST",
      headers: {
        ...headers,
        "Content-Type": "application/json"
      },
      body,
      ...defaultProviderRequestOptions
    });
  }

  private async putJson(url: string, headers: Record<string, string>, body: unknown) {
    await this.http.requestOk(url, {
      method: "PUT",
      headers: {
        ...headers,
        "Content-Type": "application/json"
      },
      body,
      ...defaultProviderRequestOptions
    });
  }

  private async getComments(
    connection: JiraCloudConnection,
    itemId: string
  ): Promise<readonly TrackerComment[]> {
    const response = await this.getJson(
      `${jiraCloudBaseUrl(connection)}/rest/api/3/issue/${encodeURIComponent(itemId)}/comment`,
      jiraCloudHeaders(connection),
      JiraCommentsResponseSchema
    );

    return mapJiraComments(response);
  }
}

export class JiraDataCenterTrackerAdapter
  implements ITaskTrackerReader, ITaskTrackerWriter, ISourceControlReader, INativeFieldDiscovery
{
  private readonly http: EffectJsonHttpClient;

  constructor(fetcher: FetchLike = defaultFetch) {
    this.http = new EffectJsonHttpClient(fetcher, "Jira Data Center");
  }

  async discoverNativeFields(request: DiscoverNativeFieldsRequest): Promise<NativeFieldDiscovery> {
    const connection = assertJiraDataCenter(request.connection);
    const baseUrl = jiraDataCenterBaseUrl(connection);
    return discoverJiraNativeFields({
      apiPrefix: "/rest/api/2",
      baseUrl,
      headers: jiraDataCenterHeaders(connection),
      http: this.http,
      provider: "jira-data-center",
      request
    });
  }

  async fetchTrackedItem(request: FetchTrackedItemRequest): Promise<TrackedItem> {
    const connection = assertJiraDataCenter(request.connection);
    const baseUrl = jiraDataCenterBaseUrl(connection);
    const url = `${baseUrl}/rest/api/2/issue/${encodeURIComponent(
      request.itemId
    )}?fields=*all`;
    const [issue, comments] = await Promise.all([
      this.getJson(url, jiraDataCenterHeaders(connection), JiraIssueResponseSchema),
      this.getComments(connection, request.itemId)
    ]);
    return mapJiraIssue(
      issue,
      "jira-data-center",
      connection.fieldMappings,
      comments,
      `${baseUrl}/browse/${issue.key}`,
      jiraAllowedHosts(baseUrl)
    );
  }

  async getSprintCoverage(request: SprintCoverageRequest): Promise<SprintCoverage> {
    const connection = assertJiraDataCenter(request.connection);
    const baseUrl = jiraDataCenterBaseUrl(connection);
    return getJiraSprintCoverage({
      baseUrl,
      apiPrefix: "/rest/api/2",
      headers: jiraDataCenterHeaders(connection),
      sprintName: request.sprintName,
      linkedItemIds: request.linkedItemIds,
      http: this.http,
      provider: "jira-data-center"
    });
  }

  async addComment(request: Parameters<ITaskTrackerWriter["addComment"]>[0]): Promise<boolean> {
    const connection = assertJiraDataCenter(request.connection);
    const baseUrl = jiraDataCenterBaseUrl(connection);
    await this.postJson(
      `${baseUrl}/rest/api/2/issue/${encodeURIComponent(
        request.itemId
      )}/comment`,
      jiraDataCenterHeaders(connection),
      { body: request.markdownMessage }
    );
    return true;
  }

  async pushHandoffStatus(
    request: Parameters<ITaskTrackerWriter["pushHandoffStatus"]>[0]
  ): Promise<boolean> {
    const connection = assertJiraDataCenter(request.connection);
    const baseUrl = jiraDataCenterBaseUrl(connection);
    const field = connection.fieldMappings?.handoffStatus;
    if (!field) throw new Error("No Jira Data Center handoff status field is configured.");
    await this.putJson(
      `${baseUrl}/rest/api/2/issue/${encodeURIComponent(request.itemId)}`,
      jiraDataCenterHeaders(connection),
      { fields: { [field]: request.status } }
    );
    return true;
  }

  async pushDesignSpec(
    request: Parameters<ITaskTrackerWriter["pushDesignSpec"]>[0]
  ): Promise<boolean> {
    const connection = assertJiraDataCenter(request.connection);
    const baseUrl = jiraDataCenterBaseUrl(connection);
    const field = connection.fieldMappings?.designSpec;
    if (!field) throw new Error("No Jira Data Center design spec field is configured.");
    await this.putJson(
      `${baseUrl}/rest/api/2/issue/${encodeURIComponent(request.itemId)}`,
      jiraDataCenterHeaders(connection),
      {
        fields: {
          [field]: `${request.markdownSpec}\n\n${JSON.stringify(request.designTokens, null, 2)}`
        }
      }
    );
    return true;
  }

  async getDevelopmentFeed(request: Parameters<ISourceControlReader["getDevelopmentFeed"]>[0]) {
    return {
      itemId: request.itemId,
      pullRequests: [],
      commits: [],
      branches: []
    };
  }

  async linkBranch(request: Parameters<ISourceControlReader["linkBranch"]>[0]): Promise<BranchLink> {
    return { name: request.branchName };
  }

  private async getJson<TResponse>(
    url: string,
    headers: Record<string, string>,
    schema: Schema.Schema<TResponse, any, never>
  ): Promise<TResponse> {
    return this.http.getJsonDecoded(url, schema, {
      headers,
      ...defaultProviderRequestOptions
    });
  }

  private async postJson(url: string, headers: Record<string, string>, body: unknown) {
    return this.http.requestOk(url, {
      method: "POST",
      headers: {
        ...headers,
        "Content-Type": "application/json"
      },
      body,
      ...defaultProviderRequestOptions
    });
  }

  private async putJson(url: string, headers: Record<string, string>, body: unknown) {
    await this.http.requestOk(url, {
      method: "PUT",
      headers: {
        ...headers,
        "Content-Type": "application/json"
      },
      body,
      ...defaultProviderRequestOptions
    });
  }

  private async getComments(
    connection: JiraDataCenterConnection,
    itemId: string
  ): Promise<readonly TrackerComment[]> {
    const response = await this.getJson(
      `${jiraDataCenterBaseUrl(connection)}/rest/api/2/issue/${encodeURIComponent(itemId)}/comment`,
      jiraDataCenterHeaders(connection),
      JiraCommentsResponseSchema
    );

    return mapJiraComments(response);
  }
}

const mapJiraIssue = (
  issue: JiraIssueResponse,
  provider: "jira-cloud" | "jira-data-center",
  fieldMappings?: Record<string, string>,
  comments: readonly TrackerComment[] = [],
  sourceUrl?: string,
  allowedHosts: readonly string[] = []
): TrackedItem => {
  const fields = issue.fields ?? {};
  const acceptanceField = fieldMappings?.acceptanceCriteria;
  const acceptanceContent = acceptanceField ? jiraFieldToText(fields[acceptanceField]) : undefined;

  return {
    provider,
    id: trustedShortProviderText(issue.id),
    key: trustedShortProviderText(issue.key),
    title: trustedShortProviderText(jiraFieldToText(fields.summary)),
    state: trustedShortProviderText(jiraFieldToText((fields.status as { name?: string } | undefined)?.name)),
    description: trustedProviderText(jiraFieldToText(fields.description)),
    acceptanceCriteria: acceptanceContent
      ? {
          format: "plain",
          content: trustedProviderText(acceptanceContent)
        }
      : undefined,
    sprint: trustedShortProviderText(jiraFieldToText(fields.sprint)),
    handoffStatus: fieldMappings?.handoffStatus
      ? trustedShortProviderText(jiraFieldToText(fields[fieldMappings.handoffStatus]))
      : undefined,
    comments,
    pullRequests: [],
    commits: [],
    branches: [],
    links: trustedProviderLinks([sourceUrl], {
      allowedHosts,
      providerName: provider === "jira-cloud" ? "Jira Cloud" : "Jira Data Center"
    }),
    capabilities: createDefaultCapabilities({
      canWriteComments: true,
      canPushDesignSpec: true,
      canPushHandoffStatus: true
    })
  };
};

const mapJiraComments = (response: JiraCommentsResponse): readonly TrackerComment[] => {
  return (response.comments ?? []).map((comment) => ({
    id: comment.id,
    author:
      trustedOptionalShortText(
        comment.author?.displayName ?? comment.author?.name ?? comment.author?.emailAddress
      ),
    body: trustedProviderText(jiraFieldToText(comment.body)),
    createdAt: trustedOptionalShortText(comment.created)
  }));
};

const getJiraSprintCoverage = async (request: {
  readonly baseUrl: string;
  readonly apiPrefix: "/rest/api/2" | "/rest/api/3";
  readonly headers: Record<string, string>;
  readonly sprintName: string;
  readonly linkedItemIds: readonly string[];
  readonly http: EffectJsonHttpClient;
  readonly provider: "jira-cloud" | "jira-data-center";
}): Promise<SprintCoverage> => {
  const jql = encodeURIComponent(`Sprint = "${request.sprintName}"`);
  const pageSize = 100;
  const ids: string[] = [];
  const budget = new ProviderPaginationBudget({
    operation: "sprint coverage",
    provider: request.provider === "jira-cloud" ? "Jira Cloud" : "Jira Data Center"
  });
  let startAt = 0;
  let total = Number.POSITIVE_INFINITY;

  while (startAt < total) {
    budget.beforeFetch();
    const search = await request.http.getJsonDecoded(
      `${request.baseUrl}${request.apiPrefix}/search?jql=${jql}&fields=id,key&startAt=${startAt}&maxResults=${pageSize}`,
      JiraSearchResponseSchema,
      {
        headers: request.headers,
        ...defaultProviderRequestOptions
      }
    );
    const issues = search.issues ?? [];
    ids.push(...issues.map((issue) => issue.key));
    total = search.total ?? ids.length;

    if (issues.length === 0) {
      break;
    }

    startAt += issues.length;
    budget.recordCursor(String(startAt));
  }

  return calculateSprintCoverage(request.provider, request.sprintName, ids, request.linkedItemIds);
};

const discoverJiraNativeFields = async (options: {
  readonly apiPrefix: "/rest/api/2" | "/rest/api/3";
  readonly baseUrl: string;
  readonly headers: Record<string, string>;
  readonly http: EffectJsonHttpClient;
  readonly provider: "jira-cloud" | "jira-data-center";
  readonly request: DiscoverNativeFieldsRequest;
}): Promise<NativeFieldDiscovery> => {
  const fieldDefinitions = await options.http.getJsonDecoded(
    `${options.baseUrl}${options.apiPrefix}/field`,
    JiraFieldsResponseSchema,
    {
      headers: options.headers,
      ...defaultProviderRequestOptions
    }
  );
  const createMetaFields =
    options.request.projectKey && options.request.issueTypeId
      ? await options.http.getJsonDecoded(
          `${options.baseUrl}${options.apiPrefix}/issue/createmeta/${encodeURIComponent(
            options.request.projectKey
          )}/issuetypes/${encodeURIComponent(options.request.issueTypeId)}`,
          JiraCreateMetaFieldsResponseSchema,
          {
            headers: options.headers,
            ...defaultProviderRequestOptions
          }
        )
      : { fields: {} };
  const transitions = options.request.sampleItemId
    ? await options.http.getJsonDecoded(
        `${options.baseUrl}${options.apiPrefix}/issue/${encodeURIComponent(
          options.request.sampleItemId
        )}/transitions`,
        JiraTransitionsResponseSchema,
        {
          headers: options.headers,
          ...defaultProviderRequestOptions
        }
      )
    : { transitions: [] };
  const fields = mapJiraNativeFields(fieldDefinitions, createMetaFields.fields ?? {});

  return {
    fields,
    provider: options.provider,
    suggestedMappings: suggestNativeFieldMappings(fields),
    workflowStates: mapJiraWorkflowStates(transitions.transitions ?? [])
  };
};

type JiraFieldDefinition = ReadonlyApiDto<JiraCloudFieldDto & JiraDataCenterFieldDto>;
type JiraCreateMetaField = ReadonlyApiDto<
  JiraCloudCreateMetaFieldDto & JiraDataCenterCreateMetaFieldDto
>;
type JiraTransition = ReadonlyApiDto<JiraCloudTransitionDto & JiraDataCenterTransitionDto>;

const mapJiraNativeFields = (
  fields: readonly JiraFieldDefinition[],
  createMetaFields: Record<string, JiraCreateMetaField>
): readonly NativeFieldDescriptor[] =>
  fields.map((fieldDefinition) => {
    const metadata = createMetaFields[fieldDefinition.id] ?? createMetaFields[fieldDefinition.key ?? ""];
    return {
      ...(metadata?.allowedValues
        ? { allowedValues: metadata.allowedValues.flatMap(jiraAllowedValueLabel) }
        : {}),
      custom: fieldDefinition.custom === true || fieldDefinition.id.startsWith("customfield_"),
      id: fieldDefinition.id,
      name: fieldDefinition.name,
      required: metadata?.required === true,
      type: jiraFieldType(fieldDefinition)
    };
  });

const mapJiraWorkflowStates = (
  transitions: readonly JiraTransition[]
): readonly NativeWorkflowState[] =>
  transitions.flatMap((transition) => {
    const name = transition.to?.name ?? transition.name;
    if (!name) {
      return [];
    }

    return [
      {
        ...(transition.to?.statusCategory?.key ?? transition.to?.statusCategory?.name
          ? { category: transition.to.statusCategory.key ?? transition.to.statusCategory.name }
          : {}),
        ...(transition.id ? { id: transition.id } : {}),
        name
      }
    ];
  });

const jiraAllowedValueLabel = (
  value: Schema.Schema.Type<typeof JiraAllowedValueSchema>
): readonly string[] => {
  const label = value.value ?? value.name ?? (value.id === undefined ? undefined : String(value.id));
  return label ? [label] : [];
};

const jiraFieldType = (fieldDefinition: JiraFieldDefinition): string => {
  const schema = fieldDefinition.schema;
  if (!schema?.type) {
    return "unknown";
  }

  return schema.items ? `${schema.type}<${schema.items}>` : schema.type;
};

const assertJiraCloud = (connection: TrackerConnection): JiraCloudConnection => {
  if (connection.provider !== "jira-cloud") {
    throw new Error("JiraCloudTrackerAdapter received a non-Jira Cloud connection.");
  }
  return connection;
};

const assertJiraDataCenter = (connection: TrackerConnection): JiraDataCenterConnection => {
  if (connection.provider !== "jira-data-center") {
    throw new Error("JiraDataCenterTrackerAdapter received a non-Jira Data Center connection.");
  }
  return connection;
};

const jiraCloudHeaders = (connection: JiraCloudConnection): Record<string, string> => ({
  Authorization: `Basic ${btoa(`${connection.email}:${connection.apiToken}`)}`,
  Accept: "application/json"
});

const jiraDataCenterHeaders = (connection: JiraDataCenterConnection): Record<string, string> => ({
  Authorization: `Bearer ${connection.token}`,
  Accept: "application/json"
});

const jiraCloudBaseUrl = (connection: JiraCloudConnection): string =>
  trustedProviderBaseUrl(connection.siteUrl, {
    allowedHosts: ["*.atlassian.net"],
    defaultBaseUrl: "https://example.atlassian.net",
    providerName: "Jira Cloud"
  });

const jiraDataCenterBaseUrl = (connection: JiraDataCenterConnection): string =>
  trustedProviderBaseUrl(connection.baseUrl, {
    allowedHosts: dynamicAllowedHosts(connection.baseUrl),
    defaultBaseUrl: "",
    providerName: "Jira Data Center"
  });

const jiraAllowedHosts = (baseUrl: string): readonly string[] => dynamicAllowedHosts(baseUrl);

const trustedOptionalShortText = (value: string | undefined): string | undefined =>
  value === undefined ? undefined : trustedShortProviderText(value);

const jiraFieldToText = (value: unknown): string => {
  if (value === undefined || value === null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return joinJiraFieldText(value, ", ");

  if (typeof value === "object") {
    const objectValue = value as Record<string, unknown>;
    if (typeof objectValue.name === "string") return objectValue.name;
    if (typeof objectValue.value === "string") return objectValue.value;
    if (Array.isArray(objectValue.content)) {
      return joinJiraFieldText(objectValue.content, "\n");
    }
    if (typeof objectValue.text === "string") return objectValue.text;
  }

  return "";
};

const joinJiraFieldText = (values: readonly unknown[], separator: string): string => {
  return values.reduce<string>((result, value) => {
    const text = jiraFieldToText(value);
    if (!text) {
      return result;
    }

    return result ? `${result}${separator}${text}` : text;
  }, "");
};

const toJiraCloudAdf = (text: string) => ({
  type: "doc",
  version: 1,
  content: text.split(/\r?\n/).map((line) => ({
    type: "paragraph",
    content: line ? [{ type: "text", text: line }] : []
  }))
});
