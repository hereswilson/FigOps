import { Schema } from "effect";
import { EffectGraphQlClient, defaultProviderRequestOptions } from "@core/http/EffectProviderHttp";
import type { FetchLike } from "@core/http/FetchLike";
import { defaultFetch } from "@core/http/FetchLike";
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
  linearCommentMutationDocument,
  linearIssueDocument,
  linearNativeFieldsDocument,
  linearSprintCoverageDocument,
  linearUpdateHandoffStatusDocument
} from "./LinearGraphQlDocuments";
import {
  trustedProviderBaseUrl,
  trustedProviderLinks,
  trustedProviderText,
  trustedShortProviderText
} from "./ProviderContentTrust";
import { calculateIdentifierGroupSprintCoverage } from "./SprintCoverageCalculator";

type LinearConnection = ExternalTrackerConnection & {
  readonly provider: "linear";
};

export class LinearTrackerAdapter
  implements ITaskTrackerReader, ITaskCommentWriter, IHandoffStatusWriter, INativeFieldDiscovery
{
  constructor(private readonly fetcher: FetchLike = defaultFetch) {}

  async fetchTrackedItem(request: FetchTrackedItemRequest): Promise<TrackedItem> {
    const connection = assertLinear(request.connection);
    const response: LinearIssueData = await this.graphql(
      connection,
      linearIssueDocument.source,
      { id: request.itemId },
      LinearIssueDataSchema
    );
    const issue = response.issue;
    if (!issue) {
      throw new Error(`Linear issue ${request.itemId} was not found.`);
    }

    return mapLinearIssue(issue, request.itemId);
  }

  async getSprintCoverage(request: SprintCoverageRequest): Promise<SprintCoverage> {
    const connection = assertLinear(request.connection);
    const issuesForCoverage: { readonly id?: string; readonly identifier?: string }[] = [];
    let after: string | null = null;
    let hasNextPage = true;

    while (hasNextPage) {
      const response: LinearSprintCoverageData = await this.graphql(
        connection,
        linearSprintCoverageDocument.source,
        {
          cycleName: request.sprintName,
          after
        },
        LinearSprintCoverageDataSchema
      );
      const issues = response.issues?.nodes ?? [];
      issuesForCoverage.push(...issues);
      hasNextPage = response.issues?.pageInfo?.hasNextPage ?? false;
      after = response.issues?.pageInfo?.endCursor ?? null;

      if (issues.length === 0) {
        break;
      }
    }

    const uniqueIssues = uniqueBy(
      issuesForCoverage,
      (issue) => issue.id ?? issue.identifier ?? ""
    ).filter((issue) => issue.id || issue.identifier);
    return calculateIdentifierGroupSprintCoverage(
      "linear",
      request.sprintName,
      uniqueIssues.map((issue) => [issue.identifier ?? "", issue.id ?? ""]),
      request.linkedItemIds
    );
  }

  async addComment(request: Parameters<ITaskCommentWriter["addComment"]>[0]): Promise<boolean> {
    const connection = assertLinear(request.connection);
    const response: LinearCommentCreateData = await this.graphql(
      connection,
      linearCommentMutationDocument.source,
      {
        issueId: request.itemId,
        body: request.markdownMessage
      },
      LinearCommentCreateDataSchema
    );

    return response.commentCreate?.success === true;
  }

  async pushHandoffStatus(
    request: Parameters<IHandoffStatusWriter["pushHandoffStatus"]>[0]
  ): Promise<boolean> {
    const connection = assertLinear(request.connection);
    const response: LinearIssueUpdateData = await this.graphql(
      connection,
      linearUpdateHandoffStatusDocument.source,
      {
        issueId: request.itemId,
        stateId: trustedShortProviderText(request.status)
      },
      LinearIssueUpdateDataSchema
    );

    return response.issueUpdate?.success === true;
  }

  async discoverNativeFields(
    request: DiscoverNativeFieldsRequest
  ): Promise<NativeFieldDiscovery> {
    const connection = assertLinear(request.connection);
    const response: LinearNativeFieldsData = await this.graphql(
      connection,
      linearNativeFieldsDocument.source,
      {},
      LinearNativeFieldsDataSchema
    );
    const fields = [
      ...linearBuiltInFields(),
      ...linearLabelGroupFields(response.issueLabels?.nodes ?? [])
    ];

    return {
      provider: "linear",
      fields,
      suggestedMappings: suggestNativeFieldMappings(fields),
      workflowStates: (response.workflowStates?.nodes ?? []).flatMap(mapLinearWorkflowState)
    };
  }

  private async graphql<TData>(
    connection: LinearConnection,
    query: string,
    variables: Record<string, unknown>,
    schema: Schema.Schema<TData, any, never>
  ): Promise<TData> {
    return new EffectGraphQlClient(this.fetcher, {
      endpoint: linearGraphQlUrl(connection),
      provider: "Linear",
      headers: linearHeaders(connection),
    }).sendDecoded(query, variables, schema, {
      ...defaultProviderRequestOptions
    });
  }
}

const NullableStringSchema = Schema.Union(Schema.String, Schema.Null);

const LinearCommentResponseSchema = Schema.Struct({
  id: Schema.optional(Schema.String),
  body: Schema.optional(Schema.String),
  createdAt: Schema.optional(Schema.String),
  user: Schema.optional(
    Schema.Union(
      Schema.Struct({
        name: Schema.optional(Schema.String),
        displayName: Schema.optional(Schema.String),
        email: Schema.optional(Schema.String)
      }),
      Schema.Null
    )
  )
});
type LinearCommentResponse = Schema.Schema.Type<typeof LinearCommentResponseSchema>;

const LinearIssueResponseSchema = Schema.Struct({
  id: Schema.optional(Schema.String),
  identifier: Schema.optional(Schema.String),
  title: Schema.optional(Schema.String),
  description: Schema.optional(NullableStringSchema),
  url: Schema.optional(Schema.String),
  state: Schema.optional(
    Schema.Union(
      Schema.Struct({
        name: Schema.optional(Schema.String)
      }),
      Schema.Null
    )
  ),
  cycle: Schema.optional(
    Schema.Union(
      Schema.Struct({
        name: Schema.optional(Schema.String)
      }),
      Schema.Null
    )
  ),
  comments: Schema.optional(
    Schema.Struct({
      nodes: Schema.optional(Schema.Array(LinearCommentResponseSchema))
    })
  )
});
type LinearIssueResponse = Schema.Schema.Type<typeof LinearIssueResponseSchema>;

const LinearIssueDataSchema = Schema.Struct({
  issue: Schema.optional(Schema.Union(LinearIssueResponseSchema, Schema.Null))
});
type LinearIssueData = Schema.Schema.Type<typeof LinearIssueDataSchema>;

const LinearSprintCoverageIssueSchema = Schema.Struct({
  id: Schema.optional(Schema.String),
  identifier: Schema.optional(Schema.String)
});

const LinearSprintCoverageDataSchema = Schema.Struct({
  issues: Schema.optional(
    Schema.Struct({
      nodes: Schema.optional(Schema.Array(LinearSprintCoverageIssueSchema)),
      pageInfo: Schema.optional(
        Schema.Struct({
          hasNextPage: Schema.optional(Schema.Boolean),
          endCursor: Schema.optional(NullableStringSchema)
        })
      )
    })
  )
});
type LinearSprintCoverageData = Schema.Schema.Type<typeof LinearSprintCoverageDataSchema>;

const LinearCommentCreateDataSchema = Schema.Struct({
  commentCreate: Schema.optional(
    Schema.Struct({
      success: Schema.optional(Schema.Boolean)
    })
  )
});
type LinearCommentCreateData = Schema.Schema.Type<typeof LinearCommentCreateDataSchema>;

const LinearIssueUpdateDataSchema = Schema.Struct({
  issueUpdate: Schema.optional(
    Schema.Struct({
      success: Schema.optional(Schema.Boolean)
    })
  )
});
type LinearIssueUpdateData = Schema.Schema.Type<typeof LinearIssueUpdateDataSchema>;

const LinearWorkflowStateSchema = Schema.Struct({
  color: Schema.optional(NullableStringSchema),
  id: Schema.optional(Schema.String),
  name: Schema.optional(Schema.String),
  type: Schema.optional(Schema.String)
});
type LinearWorkflowStateResponse = Schema.Schema.Type<typeof LinearWorkflowStateSchema>;

const LinearIssueLabelSchema = Schema.Struct({
  group: Schema.optional(
    Schema.Union(
      Schema.Struct({
        id: Schema.optional(Schema.String),
        name: Schema.optional(Schema.String)
      }),
      Schema.Null
    )
  ),
  id: Schema.optional(Schema.String),
  name: Schema.optional(Schema.String)
});
type LinearIssueLabelResponse = Schema.Schema.Type<typeof LinearIssueLabelSchema>;

const LinearNativeFieldsDataSchema = Schema.Struct({
  issueLabels: Schema.optional(
    Schema.Struct({
      nodes: Schema.optional(Schema.Array(LinearIssueLabelSchema))
    })
  ),
  workflowStates: Schema.optional(
    Schema.Struct({
      nodes: Schema.optional(Schema.Array(LinearWorkflowStateSchema))
    })
  )
});
type LinearNativeFieldsData = Schema.Schema.Type<typeof LinearNativeFieldsDataSchema>;

const assertLinear = (connection: TrackerConnection): LinearConnection => {
  if (connection.provider !== "linear") {
    throw new Error("LinearTrackerAdapter received a non-Linear connection.");
  }

  return connection as LinearConnection;
};

const mapLinearIssue = (issue: LinearIssueResponse, fallbackId: string): TrackedItem => {
  const description = trustedProviderText(issue.description);

  return {
    provider: "linear",
    id: issue.id ?? fallbackId,
    key: issue.identifier ?? fallbackId,
    title: trustedShortProviderText(issue.title),
    state: trustedShortProviderText(issue.state?.name),
    description,
    ...(description
      ? {
          acceptanceCriteria: {
            format: "markdown" as const,
            content: description
          }
        }
      : {}),
    ...(issue.cycle?.name ? { sprint: trustedShortProviderText(issue.cycle.name) } : {}),
    comments: mapLinearComments(issue.comments?.nodes ?? []),
    pullRequests: [],
    commits: [],
    branches: [],
    links: linearLinks([issue.url]),
    capabilities: createDefaultCapabilities({
      canWriteComments: true,
      canPushDesignSpec: true,
      canPushHandoffStatus: true
    })
  };
};

const mapLinearComments = (
  comments: readonly LinearCommentResponse[]
): readonly TrackerComment[] =>
  comments.map((comment) => ({
    id: comment.id ?? "",
    author: trustedShortProviderText(
      comment.user?.displayName ?? comment.user?.name ?? comment.user?.email
    ),
    body: trustedProviderText(comment.body),
    createdAt: trustedShortProviderText(comment.createdAt)
  }));

const linearBuiltInFields = (): readonly NativeFieldDescriptor[] => [
  { custom: false, id: "title", name: "Title", type: "string" },
  { custom: false, id: "description", name: "Description", type: "markdown" },
  { custom: false, id: "stateId", name: "Handoff Status", type: "workflowState" },
  { custom: false, id: "cycleId", name: "Sprint / Cycle", type: "cycle" },
  { custom: false, id: "projectId", name: "Project", type: "project" },
  { custom: false, id: "assigneeId", name: "Assignee", type: "user" }
];

const linearLabelGroupFields = (
  labels: readonly LinearIssueLabelResponse[]
): readonly NativeFieldDescriptor[] => {
  const grouped = new Map<string, { readonly name: string; readonly values: string[] }>();
  labels.forEach((label) => {
    const groupId = label.group?.id ?? label.group?.name;
    const labelName = label.name;
    if (!groupId || !labelName) {
      return;
    }

    const existing = grouped.get(groupId) ?? {
      name: label.group?.name ?? groupId,
      values: []
    };
    existing.values.push(labelName);
    grouped.set(groupId, existing);
  });

  return [...grouped.entries()].map(([groupId, group]) => ({
    allowedValues: uniqueStrings(group.values),
    custom: true,
    id: `labelGroup:${groupId}`,
    name: `${group.name} labels`,
    type: "label"
  }));
};

const mapLinearWorkflowState = (
  state: LinearWorkflowStateResponse
): readonly NativeWorkflowState[] =>
  state.name
    ? [
        {
          ...(state.type ? { category: state.type } : {}),
          ...(state.color ? { color: state.color } : {}),
          ...(state.id ? { id: state.id } : {}),
          name: state.name
        }
      ]
    : [];

const linearHeaders = (connection: LinearConnection): Record<string, string> => ({
  Accept: "application/json",
  "Content-Type": "application/json",
  ...(connection.profile.token ? { Authorization: `Bearer ${connection.profile.token}` } : {})
});

const linearGraphQlUrl = (connection: LinearConnection): string => {
  const baseUrl = trustedProviderBaseUrl(connection.profile.baseUrl, {
    allowedHosts: ["api.linear.app"],
    defaultBaseUrl: "https://api.linear.app/graphql",
    providerName: "Linear"
  });
  return baseUrl.endsWith("/graphql") ? baseUrl : `${baseUrl}/graphql`;
};

const linearLinks = (values: readonly (string | null | undefined)[]): readonly string[] =>
  trustedProviderLinks(values, {
    allowedHosts: ["linear.app", "*.linear.app"],
    providerName: "Linear"
  });

const uniqueBy = <TItem>(
  values: readonly TItem[],
  keySelector: (value: TItem) => string
): readonly TItem[] => {
  const seen = new Set<string>();
  return values.filter((value) => {
    const key = keySelector(value);
    if (!key || seen.has(key)) {
      return false;
    }

    seen.add(key);
    return true;
  });
};

const uniqueStrings = (values: readonly string[]): readonly string[] => [...new Set(values)];
