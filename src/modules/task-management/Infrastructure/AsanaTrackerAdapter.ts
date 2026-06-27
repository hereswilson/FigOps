import { Schema } from "effect";
import type { FetchLike } from "@core/http/FetchLike";
import { defaultFetch } from "@core/http/FetchLike";
import { EffectJsonHttpClient, defaultProviderRequestOptions } from "@core/http/EffectProviderHttp";
import type { ReadonlyApiDto } from "@core/types/ReadonlyApiDto";
import {
  getCreateAsanaTaskStoryUrl,
  getGetAsanaTaskUrl,
  getListAsanaCustomFieldSettingsUrl,
  getListAsanaProjectTasksUrl,
  getListAsanaSectionsUrl,
  getListAsanaTaskStoriesUrl,
  type AsanaCustomFieldSettingDto,
  type AsanaProjectTaskDto,
  type AsanaSectionDto,
  type AsanaStoryDto,
  type AsanaTaskDto,
  type AsanaTaskMembershipDto
} from "@generated/openapi/asana-tasks";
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
  NativeFieldDescriptor,
  NativeFieldDiscovery,
  NativeWorkflowState
} from "../Domain/NativeFieldDiscovery";
import { suggestNativeFieldMappings } from "../Domain/NativeFieldDiscovery";
import {
  createDefaultCapabilities,
  type SprintCoverage,
  type TrackerComment,
  type TrackedItem
} from "../Domain/TrackedItem";
import type { ExternalTrackerConnection, TrackerConnection } from "../Domain/TrackerConnection";
import {
  trustedProviderBaseUrl,
  trustedProviderLinks,
  trustedProviderText,
  trustedShortProviderText
} from "./ProviderContentTrust";
import { ProviderPaginationBudget } from "./ProviderPaginationBudget";
import { calculateSprintCoverage } from "./SprintCoverageCalculator";

interface AsanaEnvelope<TData> {
  readonly data: TData;
  readonly next_page?: {
    readonly offset?: string;
  } | null;
}

type AsanaConnection = ExternalTrackerConnection & {
  readonly provider: "asana";
};

type AsanaTaskResponse = ReadonlyApiDto<AsanaTaskDto>;
type AsanaProjectTaskResponse = ReadonlyApiDto<AsanaProjectTaskDto>;
type AsanaTaskMembership = ReadonlyApiDto<AsanaTaskMembershipDto>;
type AsanaStoryResponse = ReadonlyApiDto<AsanaStoryDto>;
type AsanaCustomFieldSettingResponse = ReadonlyApiDto<AsanaCustomFieldSettingDto>;
type AsanaSectionResponse = ReadonlyApiDto<AsanaSectionDto>;

const asanaTaskFields = [
  "gid",
  "name",
  "notes",
  "html_notes",
  "completed",
  "permalink_url",
  "memberships.project.name",
  "memberships.section.name",
  "assignee.name"
].join(",");

const asanaStoryFields = ["gid", "type", "text", "html_text", "created_at", "created_by.name"].join(
  ","
);

const asanaProjectTaskFields = ["gid", "completed", "memberships.section.name"].join(",");

const asanaCustomFieldSettingFields = [
  "custom_field.gid",
  "custom_field.name",
  "custom_field.resource_subtype",
  "custom_field.type",
  "custom_field.enum_options.name",
  "custom_field.enum_options.enabled",
  "custom_field.is_formula_field",
  "custom_field.id_prefix",
  "is_important"
].join(",");

export class AsanaTrackerAdapter
  implements ITaskTrackerReader, ITaskCommentWriter, IHandoffStatusWriter, INativeFieldDiscovery
{
  private readonly http: EffectJsonHttpClient;

  constructor(fetcher: FetchLike = defaultFetch) {
    this.http = new EffectJsonHttpClient(fetcher, "Asana");
  }

  async fetchTrackedItem(request: FetchTrackedItemRequest): Promise<TrackedItem> {
    const connection = assertAsana(request.connection);
    const [task, comments] = await Promise.all([
      this.getJson<AsanaTaskResponse>(
        connection,
        getGetAsanaTaskUrl(encodePathSegment(request.itemId), {
          opt_fields: asanaTaskFields
        }),
        {},
        AsanaTaskEnvelopeSchema
      ),
      this.getComments(connection, request.itemId)
    ]);

    return mapAsanaTask(task, request.itemId, comments);
  }

  async getSprintCoverage(request: SprintCoverageRequest): Promise<SprintCoverage> {
    const connection = assertAsana(request.connection);
    const projectGid = asanaProjectGid(connection);
    const tasks = await this.getPaged<AsanaProjectTaskResponse>(
      connection,
      getListAsanaProjectTasksUrl(encodePathSegment(projectGid), {
        completed_since: "now",
        limit: "100",
        opt_fields: asanaProjectTaskFields
      }),
      {},
      AsanaProjectTaskEnvelopeSchema
    );
    const matchingTasks = tasks.filter((task) =>
      task.memberships?.some((membership) => membership.section?.name === request.sprintName)
    );
    const taskIds = matchingTasks.flatMap((task) => (task.gid ? [task.gid] : []));
    return calculateSprintCoverage("asana", request.sprintName, taskIds, request.linkedItemIds);
  }

  async addComment(request: Parameters<ITaskCommentWriter["addComment"]>[0]): Promise<boolean> {
    const connection = assertAsana(request.connection);
    await this.postJson(connection, getCreateAsanaTaskStoryUrl(encodePathSegment(request.itemId)), {
      data: {
        text: request.markdownMessage
      }
    });
    return true;
  }

  async pushHandoffStatus(
    request: Parameters<IHandoffStatusWriter["pushHandoffStatus"]>[0]
  ): Promise<boolean> {
    const connection = assertAsana(request.connection);
    const field = connection.fieldMappings?.handoffStatus;
    if (!field) {
      throw new Error("No Asana handoff status custom field is configured.");
    }

    await this.putJson(connection, getGetAsanaTaskUrl(encodePathSegment(request.itemId)), {
      data: {
        custom_fields: {
          [field]: trustedShortProviderText(request.status)
        }
      }
    });
    return true;
  }

  async discoverNativeFields(
    request: DiscoverNativeFieldsRequest
  ): Promise<NativeFieldDiscovery> {
    const connection = assertAsana(request.connection);
    const projectGid = asanaProjectGidOrUndefined(connection);

    if (!projectGid) {
      const fields = asanaBuiltInFields();
      return {
        provider: "asana",
        fields,
        suggestedMappings: suggestNativeFieldMappings(fields),
        workflowStates: []
      };
    }

    const [settings, sections] = await Promise.all([
      this.getPaged<AsanaCustomFieldSettingResponse>(
        connection,
        getListAsanaCustomFieldSettingsUrl(encodePathSegment(projectGid), {
          limit: "100",
          opt_fields: asanaCustomFieldSettingFields
        }),
        {},
        AsanaCustomFieldSettingEnvelopeSchema
      ),
      this.getPaged<AsanaSectionResponse>(
        connection,
        getListAsanaSectionsUrl(encodePathSegment(projectGid), {
          limit: "100",
          opt_fields: "gid,name"
        }),
        {},
        AsanaSectionEnvelopeSchema
      )
    ]);
    const fields = [...settings.flatMap(mapAsanaCustomFieldSetting), ...asanaBuiltInFields()];

    return {
      provider: "asana",
      fields,
      suggestedMappings: suggestNativeFieldMappings(fields),
      workflowStates: sections.flatMap(mapAsanaSection)
    };
  }

  private async getComments(
    connection: AsanaConnection,
    taskGid: string
  ): Promise<readonly TrackerComment[]> {
    const stories = await this.getPaged<AsanaStoryResponse>(
      connection,
      getListAsanaTaskStoriesUrl(encodePathSegment(taskGid), {
        limit: "100",
        opt_fields: asanaStoryFields
      }),
      {},
      AsanaStoryEnvelopeSchema
    );

    const comments: TrackerComment[] = [];
    stories.forEach((story) => {
      if (story.type === "comment") {
        comments.push(mapAsanaStory(story));
      }
    });

    return comments;
  }

  private async getJson<TData>(
    connection: AsanaConnection,
    path: string,
    query: Record<string, string>,
    schema: Schema.Schema<AsanaEnvelope<TData>, any, never>
  ): Promise<TData> {
    const envelope = await this.http.getJsonDecoded(asanaUrl(connection, path, query), schema, {
      headers: asanaHeaders(connection),
      ...defaultProviderRequestOptions
    });
    return envelope.data;
  }

  private async getPaged<TData>(
    connection: AsanaConnection,
    path: string,
    query: Record<string, string>,
    schema: Schema.Schema<AsanaEnvelope<readonly TData[]>, any, never>
  ): Promise<readonly TData[]> {
    const data: TData[] = [];
    const budget = new ProviderPaginationBudget({
      operation: "paged list",
      provider: "Asana"
    });
    let offset: string | undefined;

    do {
      budget.beforeFetch();
      const envelope = await this.http.getJsonDecoded(
        asanaUrl(connection, path, { ...query, offset }),
        schema,
        {
          headers: asanaHeaders(connection),
          ...defaultProviderRequestOptions
        }
      );
      data.push(...arrayOrEmpty<TData>(envelope.data));
      offset = envelope.next_page?.offset;
      budget.recordCursor(offset);
    } while (offset);

    return data;
  }

  private async postJson(
    connection: AsanaConnection,
    path: string,
    body: unknown
  ): Promise<void> {
    await this.http.requestOk(asanaUrl(connection, path), {
      method: "POST",
      headers: {
        ...asanaHeaders(connection),
        "Content-Type": "application/json"
      },
      body,
      ...defaultProviderRequestOptions
    });
  }

  private async putJson(
    connection: AsanaConnection,
    path: string,
    body: unknown
  ): Promise<void> {
    await this.http.requestOk(asanaUrl(connection, path), {
      method: "PUT",
      headers: {
        ...asanaHeaders(connection),
        "Content-Type": "application/json"
      },
      body,
      ...defaultProviderRequestOptions
    });
  }
}

const AsanaMembershipSchema = Schema.Struct({
  project: Schema.optional(
    Schema.Struct({
      name: Schema.optional(Schema.String)
    })
  ),
  section: Schema.optional(
    Schema.Struct({
      name: Schema.optional(Schema.String)
    })
  )
});

const AsanaTaskResponseSchema = Schema.Struct({
  gid: Schema.optional(Schema.String),
  name: Schema.optional(Schema.String),
  notes: Schema.optional(Schema.String),
  html_notes: Schema.optional(Schema.String),
  completed: Schema.optional(Schema.Boolean),
  permalink_url: Schema.optional(Schema.String),
  memberships: Schema.optional(Schema.Array(AsanaMembershipSchema))
});

const AsanaProjectTaskResponseSchema = Schema.Struct({
  gid: Schema.optional(Schema.String),
  memberships: Schema.optional(Schema.Array(AsanaMembershipSchema))
});

const AsanaStoryResponseSchema = Schema.Struct({
  gid: Schema.optional(Schema.String),
  type: Schema.optional(Schema.String),
  text: Schema.optional(Schema.String),
  html_text: Schema.optional(Schema.String),
  created_at: Schema.optional(Schema.String),
  created_by: Schema.optional(
    Schema.Struct({
      name: Schema.optional(Schema.String)
    })
  )
});

const AsanaEnumOptionSchema = Schema.Struct({
  enabled: Schema.optional(Schema.Boolean),
  name: Schema.optional(Schema.String)
});

const AsanaCustomFieldSchema = Schema.Struct({
  enum_options: Schema.optional(Schema.Array(AsanaEnumOptionSchema)),
  gid: Schema.optional(Schema.String),
  id_prefix: Schema.optional(Schema.Union(Schema.String, Schema.Null)),
  is_formula_field: Schema.optional(Schema.Boolean),
  name: Schema.optional(Schema.String),
  resource_subtype: Schema.optional(Schema.String),
  type: Schema.optional(Schema.String)
});

const AsanaCustomFieldSettingSchema = Schema.Struct({
  custom_field: Schema.optional(AsanaCustomFieldSchema),
  is_important: Schema.optional(Schema.Boolean)
});

const AsanaSectionSchema = Schema.Struct({
  gid: Schema.optional(Schema.String),
  name: Schema.optional(Schema.String)
});

const AsanaNextPageSchema = Schema.Union(
  Schema.Struct({
    offset: Schema.optional(Schema.String)
  }),
  Schema.Null
);

const AsanaTaskEnvelopeSchema = Schema.Struct({
  data: AsanaTaskResponseSchema,
  next_page: Schema.optional(AsanaNextPageSchema)
});

const AsanaProjectTaskEnvelopeSchema = Schema.Struct({
  data: Schema.Array(AsanaProjectTaskResponseSchema),
  next_page: Schema.optional(AsanaNextPageSchema)
});

const AsanaStoryEnvelopeSchema = Schema.Struct({
  data: Schema.Array(AsanaStoryResponseSchema),
  next_page: Schema.optional(AsanaNextPageSchema)
});

const AsanaCustomFieldSettingEnvelopeSchema = Schema.Struct({
  data: Schema.Array(AsanaCustomFieldSettingSchema),
  next_page: Schema.optional(AsanaNextPageSchema)
});

const AsanaSectionEnvelopeSchema = Schema.Struct({
  data: Schema.Array(AsanaSectionSchema),
  next_page: Schema.optional(AsanaNextPageSchema)
});

const assertAsana = (connection: TrackerConnection): AsanaConnection => {
  if (connection.provider !== "asana") {
    throw new Error("AsanaTrackerAdapter received a non-Asana connection.");
  }

  return connection as AsanaConnection;
};

const mapAsanaTask = (
  task: AsanaTaskResponse,
  fallbackId: string,
  comments: readonly TrackerComment[]
): TrackedItem => {
  const id = task.gid ?? fallbackId;
  const acceptanceContent = task.html_notes ?? task.notes;

  return {
    provider: "asana",
    id: trustedShortProviderText(id),
    key: trustedShortProviderText(id),
    title: trustedShortProviderText(task.name),
    state: task.completed ? "Completed" : "Open",
    description: trustedOptionalProviderText(task.notes),
    ...(acceptanceContent
      ? {
          acceptanceCriteria: {
            format: task.html_notes ? ("html" as const) : ("plain" as const),
            content: trustedProviderText(acceptanceContent)
          }
        }
      : {}),
    ...(firstSectionName(task.memberships)
      ? { sprint: trustedShortProviderText(firstSectionName(task.memberships)) }
      : {}),
    comments,
    pullRequests: [],
    commits: [],
    branches: [],
    links: trustedProviderLinks([task.permalink_url], {
      allowedHosts: ["app.asana.com"],
      providerName: "Asana"
    }),
    capabilities: createDefaultCapabilities({
      canWriteComments: true,
      canPushDesignSpec: true,
      canPushHandoffStatus: true
    })
  };
};

const mapAsanaStory = (story: AsanaStoryResponse): TrackerComment => ({
  id: trustedShortProviderText(story.gid),
  author: trustedOptionalShortText(story.created_by?.name),
  body: trustedProviderText(story.text ?? story.html_text),
  createdAt: trustedOptionalShortText(story.created_at)
});

const asanaBuiltInFields = (): readonly NativeFieldDescriptor[] => [
  { custom: false, id: "name", name: "Title", type: "string" },
  { custom: false, id: "notes", name: "Description / Acceptance Criteria", type: "plain" },
  { custom: false, id: "html_notes", name: "HTML Description / Acceptance Criteria", type: "html" },
  { custom: false, id: "completed", name: "Completed", type: "boolean" },
  { custom: false, id: "memberships.section.name", name: "Section / Sprint", type: "string" }
];

const mapAsanaCustomFieldSetting = (
  setting: AsanaCustomFieldSettingResponse
): readonly NativeFieldDescriptor[] => {
  const field = setting.custom_field;
  if (!field?.gid) {
    return [];
  }
  const allowedValues = field.enum_options?.flatMap((option) =>
    option.enabled === false || !option.name ? [] : [option.name]
  );

  return [
    {
      custom: true,
      id: field.gid,
      name: field.name ?? field.gid,
      type: field.resource_subtype ?? field.type ?? "custom",
      ...(allowedValues?.length ? { allowedValues } : {}),
      ...(field.is_formula_field || field.id_prefix ? { readOnly: true } : {})
    }
  ];
};

const mapAsanaSection = (section: AsanaSectionResponse): readonly NativeWorkflowState[] =>
  section.name
    ? [
        {
          ...(section.gid ? { id: section.gid } : {}),
          name: section.name
        }
      ]
    : [];

const firstSectionName = (
  memberships: readonly AsanaTaskMembership[] | undefined
): string | undefined => memberships?.find((membership) => membership.section?.name)?.section?.name;

const asanaProjectGid = (connection: AsanaConnection): string => {
  const projectGid = connection.profile.project ?? connection.profile.repository;
  if (!projectGid) {
    throw new Error("Asana project must be configured for sprint coverage.");
  }

  return projectGid;
};

const asanaProjectGidOrUndefined = (connection: AsanaConnection): string | undefined =>
  connection.profile.project ?? connection.profile.repository;

const asanaHeaders = (connection: AsanaConnection): Record<string, string> => ({
  Accept: "application/json",
  ...(connection.profile.token ? { Authorization: `Bearer ${connection.profile.token}` } : {})
});

const asanaUrl = (
  connection: AsanaConnection,
  path: string,
  query: Record<string, string | undefined> = {}
): string => {
  const params = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => {
    if (value) {
      params.set(key, value);
    }
  });
  const queryString = params.toString();
  const normalizedPath = path.replace(/^\/+/, "");
  const separator = normalizedPath.includes("?") ? "&" : "?";
  return `${asanaApiBaseUrl(connection)}/${normalizedPath}${
    queryString ? `${separator}${queryString}` : ""
  }`;
};

const asanaApiBaseUrl = (connection: AsanaConnection): string => {
  const baseUrl = trustedProviderBaseUrl(connection.profile.baseUrl, {
    allowedHosts: ["app.asana.com"],
    defaultBaseUrl: "https://app.asana.com/api/1.0",
    providerName: "Asana"
  });
  return baseUrl.endsWith("/api/1.0") ? baseUrl : `${baseUrl}/api/1.0`;
};

const arrayOrEmpty = <TItem>(value: unknown): readonly TItem[] =>
  Array.isArray(value) ? (value as readonly TItem[]) : [];

const encodePathSegment = (value: string): string => encodeURIComponent(value);

const trustedOptionalShortText = (value: string | undefined): string | undefined =>
  value === undefined ? undefined : trustedShortProviderText(value);

const trustedOptionalProviderText = (value: string | undefined): string | undefined =>
  value === undefined ? undefined : trustedProviderText(value);
