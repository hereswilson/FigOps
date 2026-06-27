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
  createDefaultCapabilities,
  type AcceptanceCriteria,
  type SprintCoverage,
  type TrackerComment,
  type TrackedItem
} from "../Domain/TrackedItem";
import type { ExternalTrackerConnection, TrackerConnection } from "../Domain/TrackerConnection";
import {
  type DiscoverNativeFieldsRequest,
  type INativeFieldDiscovery,
  type NativeFieldDescriptor,
  type NativeFieldDiscovery,
  type NativeWorkflowState,
  suggestNativeFieldMappings
} from "../Domain/NativeFieldDiscovery";
import { ProviderPaginationBudget } from "./ProviderPaginationBudget";
import { ProviderPaginationTemplate } from "./ProviderPaginationTemplate";
import {
  trustedProviderBaseUrl,
  trustedProviderLinks,
  trustedProviderText,
  trustedShortProviderText
} from "./ProviderContentTrust";
import { calculateIdentifierGroupSprintCoverage } from "./SprintCoverageCalculator";

interface YouTrackIssueResponse {
  readonly id?: string;
  readonly idReadable?: string;
  readonly summary?: string | null;
  readonly description?: string | null;
  readonly resolved?: number | null;
  readonly project?: {
    readonly name?: string;
  } | null;
  readonly tags?: readonly {
    readonly name?: string;
  }[];
  readonly customFields?: readonly YouTrackCustomFieldResponse[];
}

interface YouTrackCoverageIssueResponse {
  readonly id?: string;
  readonly idReadable?: string;
  readonly resolved?: number | null;
}

interface YouTrackCustomFieldResponse {
  readonly name?: string;
  readonly value?: unknown;
}

interface YouTrackFieldTypeResponse {
  readonly id?: string;
  readonly presentation?: string;
}

interface YouTrackProjectCustomFieldResponse {
  readonly bundle?: {
    readonly values?: readonly YouTrackBundleValueResponse[];
  };
  readonly canBeEmpty?: boolean;
  readonly field?: {
    readonly fieldType?: YouTrackFieldTypeResponse;
    readonly id?: string;
    readonly localizedName?: string | null;
    readonly name?: string;
  } | null;
  readonly id?: string;
}

interface YouTrackGlobalCustomFieldResponse {
  readonly fieldType?: YouTrackFieldTypeResponse;
  readonly id?: string;
  readonly isUpdateable?: boolean;
  readonly localizedName?: string | null;
  readonly name?: string;
}

interface YouTrackBundleValueResponse {
  readonly archived?: boolean;
  readonly color?: string;
  readonly id?: string;
  readonly name?: string;
}

interface YouTrackCommentResponse {
  readonly id?: string;
  readonly text?: string | null;
  readonly created?: number;
  readonly deleted?: boolean;
  readonly author?: {
    readonly fullName?: string;
    readonly login?: string;
    readonly email?: string;
  } | null;
}

type YouTrackConnection = ExternalTrackerConnection & {
  readonly provider: "youtrack-cloud" | "youtrack-server";
};

const NullableStringSchema = Schema.Union(Schema.String, Schema.Null);
const NullableNumberSchema = Schema.Union(Schema.Number, Schema.Null);

const YouTrackCustomFieldSchema = Schema.Struct({
  name: Schema.optional(Schema.String),
  value: Schema.optional(Schema.Unknown)
});

const YouTrackIssueResponseSchema = Schema.Struct({
  id: Schema.optional(Schema.String),
  idReadable: Schema.optional(Schema.String),
  summary: Schema.optional(NullableStringSchema),
  description: Schema.optional(NullableStringSchema),
  resolved: Schema.optional(NullableNumberSchema),
  created: Schema.optional(Schema.Number),
  updated: Schema.optional(Schema.Number),
  project: Schema.optional(
    Schema.Union(
      Schema.Struct({
        name: Schema.optional(Schema.String)
      }),
      Schema.Null
    )
  ),
  tags: Schema.optional(
    Schema.Array(
      Schema.Struct({
        name: Schema.optional(Schema.String)
      })
    )
  ),
  customFields: Schema.optional(Schema.Array(YouTrackCustomFieldSchema))
});

const YouTrackCoverageIssueResponseSchema = Schema.Struct({
  id: Schema.optional(Schema.String),
  idReadable: Schema.optional(Schema.String),
  resolved: Schema.optional(NullableNumberSchema)
});

const YouTrackCoverageIssueListSchema = Schema.Array(YouTrackCoverageIssueResponseSchema);

const YouTrackFieldTypeSchema = Schema.Struct({
  id: Schema.optional(Schema.String),
  presentation: Schema.optional(Schema.String)
});

const YouTrackBundleValueSchema = Schema.Struct({
  archived: Schema.optional(Schema.Boolean),
  color: Schema.optional(Schema.String),
  id: Schema.optional(Schema.String),
  name: Schema.optional(Schema.String)
});

const YouTrackProjectCustomFieldSchema = Schema.Struct({
  id: Schema.optional(Schema.String),
  canBeEmpty: Schema.optional(Schema.Boolean),
  isPublic: Schema.optional(Schema.Boolean),
  field: Schema.optional(
    Schema.Union(
      Schema.Struct({
        id: Schema.optional(Schema.String),
        localizedName: Schema.optional(NullableStringSchema),
        name: Schema.optional(Schema.String),
        fieldType: Schema.optional(YouTrackFieldTypeSchema)
      }),
      Schema.Null
    )
  ),
  bundle: Schema.optional(
    Schema.Struct({
      values: Schema.optional(Schema.Array(YouTrackBundleValueSchema))
    })
  )
});

const YouTrackProjectCustomFieldListSchema = Schema.Array(YouTrackProjectCustomFieldSchema);

const YouTrackGlobalCustomFieldSchema = Schema.Struct({
  id: Schema.optional(Schema.String),
  isUpdateable: Schema.optional(Schema.Boolean),
  localizedName: Schema.optional(NullableStringSchema),
  name: Schema.optional(Schema.String),
  fieldType: Schema.optional(YouTrackFieldTypeSchema)
});

const YouTrackGlobalCustomFieldListSchema = Schema.Array(YouTrackGlobalCustomFieldSchema);

const YouTrackCommentResponseSchema = Schema.Struct({
  id: Schema.optional(Schema.String),
  text: Schema.optional(NullableStringSchema),
  created: Schema.optional(Schema.Number),
  deleted: Schema.optional(Schema.Boolean),
  author: Schema.optional(
    Schema.Union(
      Schema.Struct({
        fullName: Schema.optional(Schema.String),
        login: Schema.optional(Schema.String),
        email: Schema.optional(Schema.String)
      }),
      Schema.Null
    )
  )
});

const YouTrackCommentListSchema = Schema.Array(YouTrackCommentResponseSchema);

const issueFields =
  "id,idReadable,summary,description,resolved,created,updated,project(name),tags(name),customFields(name,value(name,presentation,text,localizedName,isResolved))";
const commentFields = "id,text,created,author(fullName,login,email)";
const commentWriteFields = "id";
const coverageFields = "id,idReadable,resolved";
const projectCustomFieldFields =
  "id,canBeEmpty,isPublic,field(id,name,localizedName,fieldType(id,presentation)),bundle(values(id,name,archived,color))";
const globalCustomFieldFields = "id,name,localizedName,fieldType(id,presentation),isUpdateable";
const pageSize = 100;

export class YouTrackTrackerAdapter
  implements ITaskTrackerReader, ITaskCommentWriter, IHandoffStatusWriter, INativeFieldDiscovery
{
  private readonly http: EffectJsonHttpClient;

  constructor(fetcher: FetchLike = defaultFetch) {
    this.http = new EffectJsonHttpClient(fetcher, "YouTrack");
  }

  async fetchTrackedItem(request: FetchTrackedItemRequest): Promise<TrackedItem> {
    const connection = assertYouTrack(request.connection);
    const [issue, comments] = await Promise.all([
      this.getJson(
        connection,
        `issues/${encodePathSegment(request.itemId)}`,
        { fields: issueFields },
        YouTrackIssueResponseSchema
      ),
      this.getComments(connection, request.itemId)
    ]);

    return mapYouTrackIssue(connection, issue, request.itemId, comments);
  }

  async getSprintCoverage(request: SprintCoverageRequest): Promise<SprintCoverage> {
    const connection = assertYouTrack(request.connection);
    const issues = await this.searchIssues(connection, sprintCoverageQuery(connection, request.sprintName));
    return calculateIdentifierGroupSprintCoverage(
      connection.provider,
      request.sprintName,
      issues.map((issue) => [issue.id ?? "", issue.idReadable ?? ""]),
      request.linkedItemIds
    );
  }

  async addComment(request: Parameters<ITaskCommentWriter["addComment"]>[0]): Promise<boolean> {
    const connection = assertYouTrack(request.connection);
    await this.http.requestOk(youTrackUrl(
      connection,
      `issues/${encodePathSegment(request.itemId)}/comments`,
      { fields: commentWriteFields }
    ), {
      method: "POST",
      headers: {
        ...youTrackHeaders(connection),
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
    const connection = assertYouTrack(request.connection);
    const field = connection.fieldMappings?.handoffStatus;
    if (!field) {
      throw new Error("No YouTrack handoff status custom field is configured.");
    }

    await this.http.requestOk(youTrackUrl(
      connection,
      `issues/${encodePathSegment(request.itemId)}`,
      { fields: "idReadable" }
    ), {
      method: "POST",
      headers: {
        ...youTrackHeaders(connection),
        "Content-Type": "application/json"
      },
      body: {
        customFields: [
          {
            $type: "SingleEnumIssueCustomField",
            name: field,
            value: {
              name: trustedShortProviderText(request.status)
            }
          }
        ]
      },
      ...defaultProviderRequestOptions
    });

    return true;
  }

  async discoverNativeFields(request: DiscoverNativeFieldsRequest): Promise<NativeFieldDiscovery> {
    const connection = assertYouTrack(request.connection);
    const projectId = request.projectKey ?? connection.profile.project;
    const discovery = projectId
      ? await this.discoverProjectNativeFields(connection, projectId)
      : await this.discoverGlobalNativeFields(connection);

    return {
      ...discovery,
      provider: connection.provider
    };
  }

  private async discoverProjectNativeFields(
    connection: YouTrackConnection,
    projectId: string
  ): Promise<Omit<NativeFieldDiscovery, "provider">> {
    const projectFields = await this.getPagedJson(
      connection,
      `admin/projects/${encodePathSegment(projectId)}/customFields`,
      projectCustomFieldFields,
      YouTrackProjectCustomFieldListSchema
    );
    const fields = projectFields.flatMap(mapYouTrackProjectCustomField);

    return {
      fields,
      suggestedMappings: suggestNativeFieldMappings(fields),
      workflowStates: youTrackWorkflowStates(projectFields)
    };
  }

  private async discoverGlobalNativeFields(
    connection: YouTrackConnection
  ): Promise<Omit<NativeFieldDiscovery, "provider">> {
    const globalFields = await this.getPagedJson(
      connection,
      "admin/customFieldSettings/customFields",
      globalCustomFieldFields,
      YouTrackGlobalCustomFieldListSchema
    );
    const fields = globalFields.flatMap(mapYouTrackGlobalCustomField);

    return {
      fields,
      suggestedMappings: suggestNativeFieldMappings(fields),
      workflowStates: []
    };
  }

  private async getComments(
    connection: YouTrackConnection,
    issueId: string
  ): Promise<readonly TrackerComment[]> {
    const comments: YouTrackCommentResponse[] = [];
    const budget = new ProviderPaginationBudget({
      operation: "comments",
      provider: "YouTrack"
    });
    let skip = 0;

    while (true) {
      budget.beforeFetch();
      const page = await this.getJson(
        connection,
        `issues/${encodePathSegment(issueId)}/comments`,
        {
          fields: commentFields,
          "$top": String(pageSize),
          "$skip": String(skip)
        },
        YouTrackCommentListSchema
      );
      comments.push(...page);
      if (page.length !== pageSize) {
        break;
      }
      skip += pageSize;
    }

    const mappedComments: TrackerComment[] = [];
    comments.forEach((comment) => {
      if (!comment.deleted) {
        mappedComments.push(mapYouTrackComment(comment));
      }
    });

    return mappedComments;
  }

  private async searchIssues(
    connection: YouTrackConnection,
    query: string
  ): Promise<readonly YouTrackCoverageIssueResponse[]> {
    const issues: YouTrackCoverageIssueResponse[] = [];
    const budget = new ProviderPaginationBudget({
      operation: "issue search",
      provider: "YouTrack"
    });
    let skip = 0;

    while (true) {
      budget.beforeFetch();
      const page = await this.getJson(
        connection,
        "issues",
        {
          fields: coverageFields,
          "$top": String(pageSize),
          "$skip": String(skip),
          query
        },
        YouTrackCoverageIssueListSchema
      );
      if (page.length === 0) {
        break;
      }
      issues.push(...page);
      skip += pageSize;
    }

    return issues;
  }

  private async getJson<TResponse>(
    connection: YouTrackConnection,
    path: string,
    query: Record<string, string>,
    schema: Schema.Schema<TResponse, any, never>
  ): Promise<TResponse> {
    return this.http.getJsonDecoded(youTrackUrl(connection, path, query), schema, {
      headers: youTrackHeaders(connection),
      ...defaultProviderRequestOptions
    });
  }

  private async getPagedJson<TItem>(
    connection: YouTrackConnection,
    path: string,
    fields: string,
    schema: Schema.Schema<readonly TItem[], any, never>
  ): Promise<readonly TItem[]> {
    return new YouTrackPagedJsonTemplate<TItem>({
      fetchPage: (skip) =>
        this.getJson(
          connection,
          path,
          {
            fields,
            "$top": String(pageSize),
            "$skip": String(skip)
          },
          schema
        ),
      operation: path
    }).collect();
  }
}

class YouTrackPagedJsonTemplate<TItem> extends ProviderPaginationTemplate<
  readonly TItem[],
  TItem,
  number | undefined
> {
  constructor(
    private readonly options: {
      readonly fetchPage: (skip: number) => Promise<readonly TItem[]>;
      readonly operation: string;
    }
  ) {
    super({ operation: options.operation, provider: "YouTrack" });
  }

  protected initialCursor(): number {
    return 0;
  }

  protected fetchPage(skip: number | undefined): Promise<readonly TItem[]> {
    return this.options.fetchPage(skip ?? 0);
  }

  protected itemsFromPage(page: readonly TItem[]): readonly TItem[] {
    return page;
  }

  protected nextCursorFromPage(page: readonly TItem[], currentCursor: number | undefined): number | undefined {
    return page.length === pageSize ? (currentCursor ?? 0) + pageSize : undefined;
  }
}

const assertYouTrack = (connection: TrackerConnection): YouTrackConnection => {
  if (connection.provider !== "youtrack-cloud" && connection.provider !== "youtrack-server") {
    throw new Error("YouTrackTrackerAdapter received a non-YouTrack connection.");
  }

  return connection as YouTrackConnection;
};

const mapYouTrackIssue = (
  connection: YouTrackConnection,
  issue: YouTrackIssueResponse,
  fallbackId: string,
  comments: readonly TrackerComment[]
): TrackedItem => {
  const id = issue.id ?? fallbackId;
  const key = issue.idReadable ?? id;
  const acceptanceCriteria = youTrackAcceptanceCriteria(issue, connection);
  const description = trustedOptionalProviderText(issue.description);
  const sprint = trustedOptionalShortProviderText(youTrackSprint(issue, connection));

  return {
    provider: connection.provider,
    id,
    key,
    title: trustedShortProviderText(issue.summary ?? ""),
    state: trustedShortProviderText(youTrackState(issue)),
    description,
    ...(acceptanceCriteria ? { acceptanceCriteria } : {}),
    ...(sprint ? { sprint } : {}),
    comments,
    pullRequests: [],
    commits: [],
    branches: [],
    links: trustedProviderLinks([youTrackIssueUrl(connection, key)], {
      allowedHosts: youTrackAllowedHosts(connection),
      providerName: "YouTrack"
    }),
    capabilities: createDefaultCapabilities({
      canWriteComments: true,
      canPushDesignSpec: true,
      canPushHandoffStatus: true
    })
  };
};

const mapYouTrackComment = (comment: YouTrackCommentResponse): TrackerComment => ({
  id: comment.id ?? "",
  author: trustedOptionalShortProviderText(
    comment.author?.fullName ?? comment.author?.login ?? comment.author?.email
  ),
  body: trustedProviderText(comment.text ?? ""),
  ...(comment.created ? { createdAt: new Date(comment.created).toISOString() } : {})
});

const youTrackAcceptanceCriteria = (
  issue: YouTrackIssueResponse,
  connection: YouTrackConnection
): AcceptanceCriteria | undefined => {
  const mappedField = connection.fieldMappings?.acceptanceCriteria;
  const field = findCustomField(issue.customFields, (name) => {
    if (mappedField) {
      return name === normalizeName(mappedField);
    }

    return name.includes("acceptance") || name.includes("criteria");
  });
  const content = fieldValueText(field?.value) ?? issue.description ?? undefined;

  return content
    ? {
        format: "plain",
        content: trustedProviderText(content)
      }
    : undefined;
};

const youTrackState = (issue: YouTrackIssueResponse): string => {
  const state = findCustomField(issue.customFields, (name) => name === "state");
  return fieldValueText(state?.value) ?? (issue.resolved ? "Resolved" : "Open");
};

const youTrackSprint = (
  issue: YouTrackIssueResponse,
  connection: YouTrackConnection
): string | undefined => {
  const mappedField = connection.fieldMappings?.sprint;
  const sprint = findCustomField(issue.customFields, (name) => {
    if (mappedField) {
      return name === normalizeName(mappedField);
    }

    return name.includes("sprint") || name.includes("iteration");
  });

  return fieldValueText(sprint?.value);
};

const findCustomField = (
  fields: readonly YouTrackCustomFieldResponse[] | undefined,
  predicate: (normalizedName: string) => boolean
): YouTrackCustomFieldResponse | undefined =>
  fields?.find((field) => field.name && predicate(normalizeName(field.name)));

const mapYouTrackProjectCustomField = (
  customField: YouTrackProjectCustomFieldResponse
): readonly NativeFieldDescriptor[] => {
  const baseName = customField.field?.name;
  if (!baseName) {
    return [];
  }

  const allowedValues = youTrackActiveBundleValueNames(customField.bundle?.values);
  return [
    {
      custom: true,
      id: baseName,
      name: customField.field?.localizedName ?? baseName,
      required: customField.canBeEmpty === undefined ? false : !customField.canBeEmpty,
      type: youTrackFieldType(customField.field?.fieldType),
      ...(allowedValues.length > 0 ? { allowedValues } : {})
    }
  ];
};

const mapYouTrackGlobalCustomField = (
  customField: YouTrackGlobalCustomFieldResponse
): readonly NativeFieldDescriptor[] => {
  if (!customField.name) {
    return [];
  }

  return [
    {
      custom: true,
      id: customField.name,
      name: customField.localizedName ?? customField.name,
      readOnly: customField.isUpdateable === undefined ? false : !customField.isUpdateable,
      type: youTrackFieldType(customField.fieldType)
    }
  ];
};

const youTrackWorkflowStates = (
  fields: readonly YouTrackProjectCustomFieldResponse[]
): readonly NativeWorkflowState[] =>
  fields.flatMap((field) => {
    if (!normalizeName(youTrackFieldType(field.field?.fieldType)).includes("state")) {
      return [];
    }

    return (field.bundle?.values ?? []).flatMap((value) =>
      !value.archived && value.name
        ? [
            {
              ...(value.color ? { color: value.color } : {}),
              ...(value.id ? { id: value.id } : {}),
              name: value.name
            }
          ]
        : []
    );
  });

const youTrackActiveBundleValueNames = (
  values: readonly YouTrackBundleValueResponse[] | undefined
): readonly string[] =>
  uniqueStrings(
    (values ?? []).flatMap((value) =>
      !value.archived && isDefinedString(value.name) ? [value.name] : []
    )
  );

const youTrackFieldType = (fieldType: YouTrackFieldTypeResponse | undefined): string =>
  fieldType?.id ?? fieldType?.presentation ?? "unknown";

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
  return (
    asString(record.text) ??
    asString(record.presentation) ??
    asString(record.localizedName) ??
    asString(record.name)
  );
};

const uniqueStrings = (values: readonly string[]): readonly string[] => {
  const seen = new Set<string>();
  return values.filter((value) => {
    if (!value || seen.has(value)) {
      return false;
    }

    seen.add(value);
    return true;
  });
};

const isDefinedString = (value: string | undefined): value is string =>
  typeof value === "string" && value.length > 0;

const sprintCoverageQuery = (connection: YouTrackConnection, sprintName: string): string => {
  const parts: string[] = [];
  if (connection.profile.project) {
    parts.push(`project: {${connection.profile.project}}`);
  }
  parts.push(`Sprint: {${sprintName}}`);
  return parts.join(" ");
};

const youTrackHeaders = (connection: YouTrackConnection): Record<string, string> => ({
  Accept: "application/json",
  ...(connection.profile.token ? { Authorization: `Bearer ${connection.profile.token}` } : {})
});

const youTrackUrl = (
  connection: YouTrackConnection,
  path: string,
  query: Record<string, string> = {}
): string => {
  const queryString = Object.entries(query)
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join("&");

  return `${youTrackApiBaseUrl(connection)}/${path}${queryString ? `?${queryString}` : ""}`;
};

const youTrackApiBaseUrl = (connection: YouTrackConnection): string =>
  `${trimSlash(youTrackBaseUrl(connection))}/api`;

const youTrackIssueUrl = (connection: YouTrackConnection, key: string): string =>
  `${trimSlash(youTrackBaseUrl(connection))}/issue/${encodePathSegment(key)}`;

const youTrackBaseUrl = (connection: YouTrackConnection): string => {
  const cloudName = connection.profile.workspace ?? connection.profile.organization;
  const defaultBaseUrl =
    connection.profile.baseUrl ??
    (connection.provider === "youtrack-cloud" && cloudName
      ? `https://${cloudName}.youtrack.cloud`
      : undefined);

  if (defaultBaseUrl) {
    return trustedProviderBaseUrl(connection.profile.baseUrl, {
      allowedHosts: youTrackAllowedHosts(connection, defaultBaseUrl),
      defaultBaseUrl,
      providerName: "YouTrack"
    });
  }

  throw new Error("YouTrack base URL must be configured.");
};

const youTrackAllowedHosts = (
  connection: YouTrackConnection,
  candidateBaseUrl = youTrackBaseUrl(connection)
): readonly string[] => [configuredHost(candidateBaseUrl)];

const trustedOptionalProviderText = (value: string | null | undefined): string | undefined =>
  value === undefined || value === null ? undefined : trustedProviderText(value);

const trustedOptionalShortProviderText = (value: string | null | undefined): string | undefined =>
  value === undefined || value === null ? undefined : trustedShortProviderText(value);

const configuredHost = (value: string): string => {
  try {
    return new URL(value).hostname;
  } catch {
    return "";
  }
};

const encodePathSegment = (value: string): string => encodeURIComponent(value);

const normalizeName = (value: string): string => value.trim().toLowerCase();

const asString = (value: unknown): string | undefined =>
  typeof value === "string" ? emptyToUndefined(value) : undefined;

const emptyToUndefined = (value: string): string | undefined => {
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
};

const trimSlash = (value: string): string => value.replace(/\/+$/, "");
