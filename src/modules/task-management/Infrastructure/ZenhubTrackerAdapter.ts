import { Schema } from "effect";
import { EffectGraphQlClient, defaultProviderRequestOptions } from "@core/http/EffectProviderHttp";
import type { FetchLike } from "@core/http/FetchLike";
import { defaultFetch } from "@core/http/FetchLike";
import type {
  FetchTrackedItemRequest,
  ITaskTrackerReader,
  SprintCoverageRequest
} from "../Domain/TaskPorts";
import {
  createDefaultCapabilities,
  type SprintCoverage,
  type TrackedItem
} from "../Domain/TrackedItem";
import type { ExternalTrackerConnection, TrackerConnection } from "../Domain/TrackerConnection";
import type {
  DiscoverNativeFieldsRequest,
  INativeFieldDiscovery,
  NativeFieldDescriptor,
  NativeFieldDiscovery,
  NativeWorkflowState
} from "../Domain/NativeFieldDiscovery";
import {
  zenhubIssueDocument,
  zenhubNativeMetadataDocument,
  zenhubSprintCoverageDocument
} from "./ZenhubGraphQlDocuments";
import {
  trustedProviderBaseUrl,
  trustedProviderLinks,
  trustedProviderText,
  trustedShortProviderText
} from "./ProviderContentTrust";
import { calculateIdentifierGroupSprintCoverage } from "./SprintCoverageCalculator";

type ZenhubConnection = ExternalTrackerConnection & {
  readonly provider: "zenhub";
};

export class ZenhubTrackerAdapter implements ITaskTrackerReader, INativeFieldDiscovery {
  constructor(private readonly fetcher: FetchLike = defaultFetch) {}

  async fetchTrackedItem(request: FetchTrackedItemRequest): Promise<TrackedItem> {
    const connection = assertZenhub(request.connection);
    const issueNumber = numericIssueNumber(request.itemId);
    const response: ZenhubIssueData = await this.graphql(
      connection,
      zenhubIssueDocument.source,
      {
        issueNumber,
        repositoryGhId: repositoryGhId(connection),
        workspaceId: workspaceId(connection)
      },
      ZenhubIssueDataSchema
    );
    const issue = response.issueByInfo;
    if (!issue) {
      throw new Error(`Zenhub issue ${request.itemId} was not found.`);
    }

    return mapZenhubIssue(issue, request.itemId);
  }

  async getSprintCoverage(request: SprintCoverageRequest): Promise<SprintCoverage> {
    const connection = assertZenhub(request.connection);
    const issuesForCoverage: ZenhubIssueResponse[] = [];
    let after: string | null = null;

    while (true) {
      const response: ZenhubSprintCoverageData = await this.graphql(
        connection,
        zenhubSprintCoverageDocument.source,
        {
          after,
          workspaceId: workspaceId(connection)
        },
        ZenhubSprintCoverageDataSchema
      );
      const page = response.workspace?.issues;
      const issues = page?.nodes ?? [];
      issuesForCoverage.push(...issues);

      if (!page?.pageInfo?.hasNextPage || !page.pageInfo.endCursor || issues.length === 0) {
        break;
      }

      after = page.pageInfo.endCursor;
    }

    const sprintIssues = uniqueBy(
      issuesForCoverage.filter((issue) => issueHasSprint(issue, request.sprintName)),
      issueIdentityKey
    );
    return calculateIdentifierGroupSprintCoverage(
      "zenhub",
      request.sprintName,
      sprintIssues.map(issueIdentifiers),
      request.linkedItemIds
    );
  }

  async discoverNativeFields(request: DiscoverNativeFieldsRequest): Promise<NativeFieldDiscovery> {
    const connection = assertZenhub(request.connection);
    const response: ZenhubNativeMetadataData = await this.graphql(
      connection,
      zenhubNativeMetadataDocument.source,
      {
        repositoryGhId: repositoryGhId(connection),
        workspaceId: workspaceId(connection)
      },
      ZenhubNativeMetadataDataSchema
    );
    const pipelines = response.workspace?.pipelinesConnection?.nodes ?? [];
    const issueTypes = response.repositoryByGhId?.assignableIssueTypes?.nodes ?? [];

    return {
      fields: zenhubNativeFields(pipelines, issueTypes),
      provider: "zenhub",
      suggestedMappings: {
        acceptanceCriteria: "body",
        handoffStatus: "pipeline",
        sprint: "sprints"
      },
      workflowStates: zenhubWorkflowStates(pipelines)
    };
  }

  private async graphql<TData>(
    connection: ZenhubConnection,
    query: string,
    variables: Record<string, unknown>,
    schema: Schema.Schema<TData, any, never>
  ): Promise<TData> {
    return new EffectGraphQlClient(this.fetcher, {
      endpoint: zenhubGraphQlUrl(connection),
      provider: "Zenhub",
      headers: zenhubHeaders(connection)
    }).sendDecoded(query, variables, schema, {
      ...defaultProviderRequestOptions
    });
  }
}

const IdSchema = Schema.Union(Schema.String, Schema.Number);
const NullableStringSchema = Schema.Union(Schema.String, Schema.Null);

const ZenhubSprintSchema = Schema.Struct({
  id: Schema.optional(Schema.String),
  name: Schema.optional(Schema.String)
});

const ZenhubSprintConnectionSchema = Schema.Struct({
  nodes: Schema.optional(Schema.Array(ZenhubSprintSchema))
});

const ZenhubIssueResponseSchema = Schema.Struct({
  id: Schema.optional(IdSchema),
  number: Schema.optional(IdSchema),
  key: Schema.optional(IdSchema),
  title: Schema.optional(Schema.String),
  body: Schema.optional(NullableStringSchema),
  state: Schema.optional(Schema.String),
  htmlUrl: Schema.optional(Schema.String),
  url: Schema.optional(Schema.String),
  permalink: Schema.optional(Schema.String),
  sprints: Schema.optional(ZenhubSprintConnectionSchema)
});
type ZenhubIssueResponse = Schema.Schema.Type<typeof ZenhubIssueResponseSchema>;

const ZenhubIssueDataSchema = Schema.Struct({
  issueByInfo: Schema.optional(Schema.Union(ZenhubIssueResponseSchema, Schema.Null))
});
type ZenhubIssueData = Schema.Schema.Type<typeof ZenhubIssueDataSchema>;

const ZenhubIssuePageSchema = Schema.Struct({
  nodes: Schema.optional(Schema.Array(ZenhubIssueResponseSchema)),
  pageInfo: Schema.optional(
    Schema.Struct({
      hasNextPage: Schema.optional(Schema.Boolean),
      endCursor: Schema.optional(NullableStringSchema)
    })
  )
});

const ZenhubSprintCoverageDataSchema = Schema.Struct({
  workspace: Schema.optional(
    Schema.Union(
      Schema.Struct({
        issues: Schema.optional(ZenhubIssuePageSchema)
      }),
      Schema.Null
    )
  )
});
type ZenhubSprintCoverageData = Schema.Schema.Type<typeof ZenhubSprintCoverageDataSchema>;

const ZenhubPipelineSchema = Schema.Struct({
  id: Schema.optional(Schema.String),
  name: Schema.optional(Schema.String)
});
type ZenhubPipeline = Schema.Schema.Type<typeof ZenhubPipelineSchema>;

const ZenhubIssueTypeSchema = Schema.Struct({
  id: Schema.optional(Schema.String),
  name: Schema.optional(Schema.String)
});
type ZenhubIssueType = Schema.Schema.Type<typeof ZenhubIssueTypeSchema>;

const ZenhubNativeMetadataDataSchema = Schema.Struct({
  workspace: Schema.optional(
    Schema.Union(
      Schema.Struct({
        pipelinesConnection: Schema.optional(
          Schema.Struct({
            nodes: Schema.optional(Schema.Array(ZenhubPipelineSchema))
          })
        )
      }),
      Schema.Null
    )
  ),
  repositoryByGhId: Schema.optional(
    Schema.Union(
      Schema.Struct({
        assignableIssueTypes: Schema.optional(
          Schema.Struct({
            nodes: Schema.optional(Schema.Array(ZenhubIssueTypeSchema))
          })
        )
      }),
      Schema.Null
    )
  )
});
type ZenhubNativeMetadataData = Schema.Schema.Type<typeof ZenhubNativeMetadataDataSchema>;

const assertZenhub = (connection: TrackerConnection): ZenhubConnection => {
  if (connection.provider !== "zenhub") {
    throw new Error("ZenhubTrackerAdapter received a non-Zenhub connection.");
  }

  return connection as ZenhubConnection;
};

const mapZenhubIssue = (issue: ZenhubIssueResponse, fallbackId: string): TrackedItem => {
  const description = issue.body ? trustedProviderText(issue.body) : undefined;
  const id = String(issue.id ?? fallbackId);
  const key = String(issue.number ?? issue.key ?? fallbackId);

  return {
    provider: "zenhub",
    id,
    key,
    title: trustedShortProviderText(issue.title),
    state: trustedShortProviderText(issue.state),
    description,
    ...(description
      ? {
          acceptanceCriteria: {
            format: "markdown" as const,
            content: description
          }
        }
      : {}),
    ...(issue.sprints?.nodes?.[0]?.name
      ? { sprint: trustedShortProviderText(issue.sprints.nodes[0].name) }
      : {}),
    comments: [],
    pullRequests: [],
    commits: [],
    branches: [],
    links: issueLinks(issue),
    capabilities: createDefaultCapabilities({
      canReadComments: false,
      canWriteComments: false,
      canPushDesignSpec: false,
      canPushHandoffStatus: false
    })
  };
};

const zenhubHeaders = (connection: ZenhubConnection): Record<string, string> => ({
  Accept: "application/json",
  "Content-Type": "application/json",
  ...(connection.profile.token ? { Authorization: `Bearer ${connection.profile.token}` } : {})
});

const zenhubGraphQlUrl = (connection: ZenhubConnection): string => {
  const baseUrl = trustedProviderBaseUrl(connection.profile.baseUrl, {
    allowedHosts: ["api.zenhub.com"],
    defaultBaseUrl: "https://api.zenhub.com/public/graphql",
    providerName: "Zenhub"
  });
  if (baseUrl.endsWith("/graphql")) {
    return baseUrl;
  }

  return baseUrl.endsWith("/public") ? `${baseUrl}/graphql` : `${baseUrl}/public/graphql`;
};

const repositoryGhId = (connection: ZenhubConnection): number => {
  const repository = connection.profile.repository;
  if (!repository || !/^\d+$/.test(repository)) {
    throw new Error("Zenhub repository must be configured as a GitHub repository numeric id string.");
  }

  return Number(repository);
};

const workspaceId = (connection: ZenhubConnection): string => {
  const workspace = connection.profile.project ?? connection.profile.workspace;
  if (!workspace) {
    throw new Error("Zenhub workspace ID must be configured as project or workspace.");
  }

  return workspace;
};

const numericIssueNumber = (itemId: string): number => {
  if (!/^\d+$/.test(itemId)) {
    throw new Error("Zenhub issue number must be numeric.");
  }

  return Number(itemId);
};

const issueHasSprint = (issue: ZenhubIssueResponse, sprintName: string): boolean =>
  issue.sprints?.nodes?.some((sprint) => sprint.name === sprintName) === true;

const issueIdentifiers = (issue: ZenhubIssueResponse): readonly string[] =>
  uniqueStrings([issue.number, issue.key, issue.id].map((id) => String(id ?? "")));

const issueIdentityKey = (issue: ZenhubIssueResponse): string =>
  issueIdentifiers(issue)[0] ?? "";

const issueLinks = (issue: ZenhubIssueResponse): readonly string[] =>
  trustedProviderLinks([issue.url, issue.htmlUrl, issue.permalink], {
    allowedHosts: [
      "api.github.com",
      "api.zenhub.com",
      "app.zenhub.com",
      "github.com",
      "zenhub.com",
      "*.github.com",
      "*.zenhub.com"
    ],
    providerName: "Zenhub"
  });

const zenhubNativeFields = (
  pipelines: readonly ZenhubPipeline[],
  issueTypes: readonly ZenhubIssueType[]
): readonly NativeFieldDescriptor[] => {
  const pipelineNames = uniqueStrings(pipelines.map((pipeline) => pipeline.name ?? ""));
  const issueTypeNames = uniqueStrings(issueTypes.map((issueType) => issueType.name ?? ""));

  return [
    {
      custom: false,
      id: "body",
      name: "Issue body",
      type: "markdown"
    },
    {
      custom: false,
      id: "pipeline",
      name: "Pipeline",
      type: "workflow",
      ...(pipelineNames.length > 0 ? { allowedValues: pipelineNames } : {})
    },
    {
      custom: false,
      id: "sprints",
      name: "Sprints",
      type: "array"
    },
    ...(issueTypeNames.length > 0
      ? [
          {
            allowedValues: issueTypeNames,
            custom: false,
            id: "issueType",
            name: "Issue Type",
            type: "enum"
          } satisfies NativeFieldDescriptor
        ]
      : [])
  ];
};

const zenhubWorkflowStates = (
  pipelines: readonly ZenhubPipeline[]
): readonly NativeWorkflowState[] =>
  pipelines.flatMap((pipeline) =>
    pipeline.name
      ? [
          {
            ...(pipeline.id ? { id: pipeline.id } : {}),
            name: pipeline.name
          }
        ]
      : []
  );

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
