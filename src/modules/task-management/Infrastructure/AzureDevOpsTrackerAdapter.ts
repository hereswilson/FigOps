import { Schema } from "effect";
import type { FetchLike } from "@core/http/FetchLike";
import { defaultFetch } from "@core/http/FetchLike";
import { EffectJsonHttpClient, defaultProviderRequestOptions } from "@core/http/EffectProviderHttp";
import { dynamicAllowedHosts } from "@core/platform/ProviderEndpointTrust";
import type { ReadonlyApiDto } from "@core/types/ReadonlyApiDto";
import type { AdoCommitRefDto, AdoPullRequestDto } from "@generated/openapi/azure-devops-source-control";
import type {
  AdoFieldDefinitionDto,
  AdoRelationDto,
  AdoStateDefinitionDto
} from "@generated/openapi/azure-devops-work-tracking";
import type {
  FetchTrackedItemRequest,
  ISourceControlReader,
  ITaskTrackerReader,
  ITaskTrackerWriter,
  SprintCoverageRequest
} from "../Domain/TaskPorts";
import {
  type INativeFieldDiscovery,
  suggestNativeFieldMappings,
  type DiscoverNativeFieldsRequest,
  type NativeFieldDescriptor,
  type NativeFieldDiscovery,
  type NativeWorkflowState
} from "../Domain/NativeFieldDiscovery";
import {
  createDefaultCapabilities,
  type BranchLink,
  type CommitSummary,
  type PullRequestSummary,
  type SprintCoverage,
  type TrackerComment,
  type TrackedItem
} from "../Domain/TrackedItem";
import type {
  AzureDevOpsConnection,
  AzureDevOpsServerConnection,
  PlatformConnection
} from "../Domain/TrackerConnection";
import {
  trustedProviderBaseUrl,
  trustedProviderLinks,
  trustedProviderText,
  trustedShortProviderText
} from "./ProviderContentTrust";
import { calculateSprintCoverage } from "./SprintCoverageCalculator";

type AzureLikeConnection = AzureDevOpsConnection | AzureDevOpsServerConnection;

type AdoRelation = ReadonlyApiDto<AdoRelationDto>;
type AdoCommitRef = ReadonlyApiDto<AdoCommitRefDto>;

export class AzureDevOpsTrackerAdapter
  implements ITaskTrackerReader, ITaskTrackerWriter, ISourceControlReader, INativeFieldDiscovery
{
  private readonly http: EffectJsonHttpClient;

  constructor(fetcher: FetchLike = defaultFetch) {
    this.http = new EffectJsonHttpClient(fetcher, "Azure DevOps");
  }

  async discoverNativeFields(request: DiscoverNativeFieldsRequest): Promise<NativeFieldDiscovery> {
    const connection = assertAzure(request.connection);
    const [fieldsResponse, statesResponse] = await Promise.all([
      this.getJson(
        adoUrl(connection, `_apis/wit/fields?$expand=extensionFields&api-version=${adoApiVersion(connection)}`),
        connection,
        AdoFieldsResponseSchema
      ),
      request.workItemType
        ? this.getJson(
            adoUrl(
              connection,
              `_apis/wit/workitemtypes/${encodeURIComponent(
                request.workItemType
              )}/states?api-version=${adoApiVersion(connection)}`
            ),
            connection,
            AdoStatesResponseSchema
          )
        : Promise.resolve({ value: [] })
    ]);
    const fields = mapAdoNativeFields(fieldsResponse.value ?? []);

    return {
      fields,
      provider: connection.provider,
      suggestedMappings: suggestNativeFieldMappings(fields),
      workflowStates: mapAdoWorkflowStates(statesResponse.value ?? [])
    };
  }

  async fetchTrackedItem(request: FetchTrackedItemRequest): Promise<TrackedItem> {
    const connection = assertAzure(request.connection);
    const url = adoUrl(
      connection,
      `_apis/wit/workitems/${encodeURIComponent(
        request.itemId
      )}?$expand=Relations&api-version=${adoApiVersion(connection)}`
    );
    const [workItem, comments] = await Promise.all([
      this.getJson(url, connection, AdoWorkItemResponseSchema),
      this.getComments(connection, request.itemId)
    ]);
    const fields = workItem.fields ?? {};
    const relations = workItem.relations ?? [];
    const development = await this.enrichDevelopmentData(connection, relations);
    const acceptanceCriteriaField =
      connection.fieldMappings?.acceptanceCriteria || "Microsoft.VSTS.Common.AcceptanceCriteria";

    return {
      provider: connection.provider,
      id: String(workItem.id),
      key: String(workItem.id),
      title: shortField(fields, "System.Title"),
      state: shortField(fields, "System.State"),
      description: trustedOptionalField(fields, "System.Description"),
      acceptanceCriteria: optionalField(fields, acceptanceCriteriaField)
        ? {
            format: "html",
            content: trustedOptionalField(fields, acceptanceCriteriaField) ?? ""
          }
        : undefined,
      sprint: trustedOptionalShortField(fields, "System.IterationPath"),
      handoffStatus: connection.fieldMappings?.handoffStatus
        ? trustedOptionalShortField(fields, connection.fieldMappings.handoffStatus)
        : undefined,
      comments,
      ...development,
      links: adoLinks(connection, [
        workItemUrl(connection, String(workItem.id)),
        ...relations.flatMap((relation) => (relation.url ? [relation.url] : []))
      ]),
      capabilities: createDefaultCapabilities({
        canReadPullRequests: true,
        canReadCommits: Boolean(connection.repositoryId),
        canReadBranches: Boolean(connection.repositoryId),
        canWriteComments: true,
        canPushDesignSpec: true,
        canPushHandoffStatus: true
      })
    };
  }

  async getSprintCoverage(request: SprintCoverageRequest): Promise<SprintCoverage> {
    const connection = assertAzure(request.connection);
    const url = adoUrl(connection, `_apis/wit/wiql?api-version=${adoApiVersion(connection)}`);
    const wiql = {
      query:
        "SELECT [System.Id] FROM WorkItems " +
        `WHERE [System.TeamProject] = '${escapeWiql(connection.project)}' ` +
        `AND [System.IterationPath] UNDER '${escapeWiql(request.sprintName)}'`
    };
    const response = await this.postJson(url, connection, wiql, AdoWiqlResponseSchema);
    const ids = response.workItems?.map((item) => String(item.id)) ?? [];
    return calculateSprintCoverage(connection.provider, request.sprintName, ids, request.linkedItemIds);
  }

  async addComment(request: Parameters<ITaskTrackerWriter["addComment"]>[0]): Promise<boolean> {
    const connection = assertAzure(request.connection);
    const url = adoUrl(
      connection,
      `_apis/wit/workItems/${encodeURIComponent(
        request.itemId
      )}/comments?api-version=${adoPreviewApiVersion(connection)}`
    );
    await this.postJson(url, connection, { text: request.markdownMessage });
    return true;
  }

  async pushHandoffStatus(
    request: Parameters<ITaskTrackerWriter["pushHandoffStatus"]>[0]
  ): Promise<boolean> {
    const connection = assertAzure(request.connection);
    const field = connection.fieldMappings?.handoffStatus;
    if (!field) throw new Error("No ADO handoff status field is configured.");
    await this.patchWorkItem(connection, request.itemId, [
      { op: "add", path: `/fields/${field}`, value: request.status }
    ]);
    return true;
  }

  async pushDesignSpec(
    request: Parameters<ITaskTrackerWriter["pushDesignSpec"]>[0]
  ): Promise<boolean> {
    const connection = assertAzure(request.connection);
    const field = connection.fieldMappings?.designSpec;
    if (!field) throw new Error("No ADO design spec field is configured.");
    await this.patchWorkItem(connection, request.itemId, [
      {
        op: "add",
        path: `/fields/${field}`,
        value: `${request.markdownSpec}\n\n${JSON.stringify(request.designTokens, null, 2)}`
      }
    ]);
    return true;
  }

  async getDevelopmentFeed(request: Parameters<ISourceControlReader["getDevelopmentFeed"]>[0]) {
    const connection = assertAzure(request.connection);
    const item = await this.fetchTrackedItem({
      itemId: request.itemId,
      connection
    });

    return {
      itemId: request.itemId,
      pullRequests: item.pullRequests,
      commits: item.commits,
      branches: item.branches
    };
  }

  async linkBranch(request: Parameters<ISourceControlReader["linkBranch"]>[0]): Promise<BranchLink> {
    return {
      name: request.branchName,
      url: branchUrl(assertAzure(request.connection), request.branchName)
    };
  }

  private async patchWorkItem(
    connection: AzureLikeConnection,
    itemId: string,
    operations: readonly Record<string, unknown>[]
  ): Promise<void> {
    const url = adoUrl(
      connection,
      `_apis/wit/workitems/${encodeURIComponent(itemId)}?api-version=${adoApiVersion(connection)}`
    );
    await this.http.requestOk(url, {
      method: "PATCH",
      headers: {
        ...adoHeaders(connection),
        "Content-Type": "application/json-patch+json"
      },
      body: operations,
      ...defaultProviderRequestOptions
    });
  }

  private async getJson<TResponse>(
    url: string,
    connection: AzureLikeConnection,
    schema: Schema.Schema<TResponse, any, never>
  ): Promise<TResponse> {
    return this.http.getJsonDecoded(url, schema, {
      headers: adoHeaders(connection),
      ...defaultProviderRequestOptions
    });
  }

  private async getComments(
    connection: AzureLikeConnection,
    itemId: string
  ): Promise<readonly TrackerComment[]> {
    const url = adoUrl(
      connection,
      `_apis/wit/workItems/${encodeURIComponent(
        itemId
      )}/comments?api-version=${adoPreviewApiVersion(connection)}`
    );
    const response = await this.getJson(url, connection, AdoCommentsResponseSchema);

    return (response.comments ?? []).map((comment) => ({
      id: String(comment.id),
      author: trustedOptionalShortText(
        comment.createdBy?.displayName ?? comment.createdBy?.uniqueName
      ),
      body: trustedProviderText(comment.text),
      createdAt: trustedOptionalShortText(comment.createdDate)
    }));
  }

  private async enrichDevelopmentData(
    connection: AzureLikeConnection,
    relations: readonly AdoRelation[]
  ): Promise<{
    readonly pullRequests: readonly PullRequestSummary[];
    readonly commits: readonly CommitSummary[];
    readonly branches: readonly BranchLink[];
  }> {
    const pullRequests = parseAdoPullRequests(relations);
    if (!connection.repositoryId || pullRequests.length === 0) {
      return {
        pullRequests,
        commits: [],
        branches: []
      };
    }

    const enriched = await Promise.all(
      pullRequests.map(async (pullRequest) => {
        try {
          return await this.enrichPullRequest(connection, pullRequest);
        } catch {
          return {
            pullRequest,
            commits: [],
            branches: []
          };
        }
      })
    );

    return {
      pullRequests: enriched.map((entry) => entry.pullRequest),
      commits: uniqueCommits(enriched.flatMap((entry) => entry.commits)),
      branches: uniqueBranches(enriched.flatMap((entry) => entry.branches))
    };
  }

  private async enrichPullRequest(
    connection: AzureLikeConnection,
    pullRequest: PullRequestSummary
  ): Promise<{
    readonly pullRequest: PullRequestSummary;
    readonly commits: readonly CommitSummary[];
    readonly branches: readonly BranchLink[];
  }> {
    const url = adoUrl(
      connection,
      `_apis/git/repositories/${encodeURIComponent(
        connection.repositoryId ?? ""
      )}/pullrequests/${encodeURIComponent(
        pullRequest.id
      )}?includeCommits=true&api-version=${adoApiVersion(connection)}`
    );
    const response = await this.getJson<AdoPullRequestResponse>(
      url,
      connection,
      AdoPullRequestResponseSchema
    );
    const commits = (response.commits ?? []).flatMap((commit) => {
      const mapped = mapAdoCommit(commit);
      return mapped.sha ? [mapped] : [];
    });
    const branchName = normalizeAdoBranchName(response.sourceRefName);
    const latestCommitSha = response.lastMergeSourceCommit?.commitId ?? commits.at(0)?.sha;
    const commitCount = commits.length > 0 ? commits.length : pullRequest.commitCount;

    return {
      pullRequest: {
        id: String(response.pullRequestId ?? pullRequest.id),
        title: trustedShortProviderText(response.title ?? pullRequest.title),
        status: mapAdoPullRequestStatus(response.status),
        ...optionalAdoUrl(connection, response.remoteUrl ?? response.url ?? pullRequest.url),
        ...(commitCount === undefined ? {} : { commitCount })
      },
      commits,
      branches: branchName
        ? [
            {
              name: branchName,
              url: branchUrl(connection, branchName),
              ...(latestCommitSha ? { latestCommitSha } : {})
            }
          ]
        : []
    };
  }

  private async postJson(
    url: string,
    connection: AzureLikeConnection,
    body: unknown,
    schema?: undefined
  ): Promise<unknown>;
  private async postJson<TResponse>(
    url: string,
    connection: AzureLikeConnection,
    body: unknown,
    schema: Schema.Schema<TResponse, any, never>
  ): Promise<TResponse>;
  private async postJson<TResponse>(
    url: string,
    connection: AzureLikeConnection,
    body: unknown,
    schema?: Schema.Schema<TResponse, any, never>
  ): Promise<TResponse | unknown> {
    const options = {
      method: "POST",
      headers: {
        ...adoHeaders(connection),
        "Content-Type": "application/json"
      },
      body,
      ...defaultProviderRequestOptions
    } as const;

    return schema
      ? this.http.getJsonDecoded(url, schema, options)
      : this.http.getJson(url, options);
  }
}

const UnknownRecordSchema = Schema.Record({ key: Schema.String, value: Schema.Unknown });

const AdoRelationSchema = Schema.Struct({
  rel: Schema.optional(Schema.String),
  url: Schema.optional(Schema.String),
  attributes: Schema.optional(UnknownRecordSchema)
});

const AdoWorkItemResponseSchema = Schema.Struct({
  id: Schema.Number,
  fields: Schema.optional(UnknownRecordSchema),
  relations: Schema.optional(Schema.Array(AdoRelationSchema))
});

const AdoFieldDefinitionSchema = Schema.Struct({
  name: Schema.optional(Schema.String),
  referenceName: Schema.optional(Schema.String),
  type: Schema.optional(Schema.String),
  usage: Schema.optional(Schema.String),
  readOnly: Schema.optional(Schema.Boolean)
});

const AdoFieldsResponseSchema = Schema.Struct({
  value: Schema.optional(Schema.Array(AdoFieldDefinitionSchema))
});

const AdoStateDefinitionSchema = Schema.Struct({
  name: Schema.String,
  color: Schema.optional(Schema.String),
  category: Schema.optional(Schema.String)
});

const AdoStatesResponseSchema = Schema.Struct({
  value: Schema.optional(Schema.Array(AdoStateDefinitionSchema))
});

const AdoWiqlResponseSchema = Schema.Struct({
  workItems: Schema.optional(
    Schema.Array(
      Schema.Struct({
        id: Schema.Number
      })
    )
  )
});

const AdoCommentResponseSchema = Schema.Struct({
  id: Schema.Union(Schema.Number, Schema.String),
  text: Schema.optional(Schema.String),
  createdDate: Schema.optional(Schema.String),
  createdBy: Schema.optional(
    Schema.Struct({
      displayName: Schema.optional(Schema.String),
      uniqueName: Schema.optional(Schema.String)
    })
  )
});

const AdoCommentsResponseSchema = Schema.Struct({
  comments: Schema.optional(Schema.Array(AdoCommentResponseSchema))
});

const AdoCommitRefSchema = Schema.Struct({
  commitId: Schema.optional(Schema.String),
  comment: Schema.optional(Schema.String),
  author: Schema.optional(
    Schema.Struct({
      name: Schema.optional(Schema.String),
      date: Schema.optional(Schema.String)
    })
  ),
  remoteUrl: Schema.optional(Schema.String),
  url: Schema.optional(Schema.String)
});

const AdoPullRequestResponseSchema = Schema.Struct({
  pullRequestId: Schema.optional(Schema.Union(Schema.Number, Schema.String)),
  title: Schema.optional(Schema.String),
  status: Schema.optional(Schema.String),
  remoteUrl: Schema.optional(Schema.String),
  url: Schema.optional(Schema.String),
  sourceRefName: Schema.optional(Schema.String),
  commits: Schema.optional(Schema.Array(AdoCommitRefSchema)),
  lastMergeSourceCommit: Schema.optional(
    Schema.Struct({
      commitId: Schema.optional(Schema.String)
    })
  )
});

const assertAzure = (connection: PlatformConnection): AzureLikeConnection => {
  if (connection.provider !== "azure-devops" && connection.provider !== "azure-devops-server") {
    throw new Error("AzureDevOpsTrackerAdapter received a non-ADO connection.");
  }

  return connection;
};

const adoUrl = (connection: AzureLikeConnection, path: string): string => {
  return `${adoProjectBaseUrl(connection)}/${path}`;
};

const adoHeaders = (connection: AzureLikeConnection): Record<string, string> => ({
  Authorization: `Basic ${btoa(`:${connection.pat}`)}`,
  Accept: "application/json"
});

const optionalField = (fields: Record<string, unknown>, name: string): string | undefined => {
  const value = fields[name];
  return typeof value === "string" ? value : value === undefined ? undefined : String(value);
};

const shortField = (fields: Record<string, unknown>, name: string): string =>
  trustedShortProviderText(optionalField(fields, name));

const trustedOptionalField = (
  fields: Record<string, unknown>,
  name: string
): string | undefined => {
  const value = optionalField(fields, name);
  return value === undefined ? undefined : trustedProviderText(value);
};

const trustedOptionalShortField = (
  fields: Record<string, unknown>,
  name: string
): string | undefined => trustedOptionalShortText(optionalField(fields, name));

const trustedOptionalShortText = (value: string | undefined): string | undefined =>
  value === undefined ? undefined : trustedShortProviderText(value);

const parseAdoPullRequests = (relations: readonly AdoRelation[]): readonly PullRequestSummary[] => {
  return relations.flatMap((relation) => {
    if (!relation.rel?.includes("ArtifactLink") || !relation.url?.includes("PullRequest")) {
      return [];
    }

    const id = relation.url.split("%2F").at(-1)?.split("/").at(-1) ?? "unknown";
    return {
      id,
      title: trustedShortProviderText(String(relation.attributes?.name ?? `PR #${id}`)),
      status: "unknown",
      ...optionalAdoUrl(undefined, relation.url)
    };
  });
};

const mapAdoPullRequestStatus = (status: string | undefined): PullRequestSummary["status"] => {
  switch (status?.toLowerCase()) {
    case "active":
      return "open";
    case "completed":
      return "merged";
    case "abandoned":
      return "abandoned";
    default:
      return "unknown";
  }
};

const mapAdoCommit = (commit: AdoCommitRef): CommitSummary => ({
  sha: commit.commitId ?? "",
  message: trustedProviderText(commit.comment),
  ...(trustedOptionalShortText(commit.author?.name)
    ? { author: trustedOptionalShortText(commit.author?.name) }
    : {}),
  ...(trustedOptionalShortText(commit.author?.date)
    ? { authoredAt: trustedOptionalShortText(commit.author?.date) }
    : {}),
  ...optionalAdoUrl(undefined, commit.remoteUrl ?? commit.url)
});

type AdoPullRequestResponse = ReadonlyApiDto<AdoPullRequestDto>;
type AdoFieldDefinition = ReadonlyApiDto<AdoFieldDefinitionDto>;
type AdoStateDefinition = ReadonlyApiDto<AdoStateDefinitionDto>;

const mapAdoNativeFields = (
  fields: readonly AdoFieldDefinition[]
): readonly NativeFieldDescriptor[] =>
  fields.flatMap((fieldDefinition) => {
    const id = fieldDefinition.referenceName ?? fieldDefinition.name;
    if (!id) {
      return [];
    }

    return [
      {
        custom: id.startsWith("Custom.") || id.includes(".Custom."),
        id: trustedShortProviderText(id),
        name: trustedShortProviderText(fieldDefinition.name ?? id),
        ...(fieldDefinition.readOnly === undefined ? {} : { readOnly: fieldDefinition.readOnly }),
        type: trustedShortProviderText(fieldDefinition.type ?? "unknown")
      }
    ];
  });

const mapAdoWorkflowStates = (
  states: readonly AdoStateDefinition[]
): readonly NativeWorkflowState[] =>
  states.map((state) => ({
    ...(state.category ? { category: trustedShortProviderText(state.category) } : {}),
    ...(state.color ? { color: trustedShortProviderText(state.color) } : {}),
    name: trustedShortProviderText(state.name)
  }));

const normalizeAdoBranchName = (refName: string | undefined): string | undefined => {
  if (!refName) {
    return undefined;
  }

  return refName.startsWith("refs/heads/") ? refName.slice("refs/heads/".length) : refName;
};

const uniqueCommits = (commits: readonly CommitSummary[]): readonly CommitSummary[] => {
  return Array.from(new Map(commits.map((commit) => [commit.sha, commit])).values());
};

const uniqueBranches = (branches: readonly BranchLink[]): readonly BranchLink[] => {
  return Array.from(new Map(branches.map((branch) => [branch.name, branch])).values());
};

const escapeWiql = (value: string): string => value.replaceAll("'", "''");

const branchUrl = (connection: AzureLikeConnection, branchName: string): string | undefined => {
  if (!connection.repositoryId) {
    return undefined;
  }

  return adoLinks(connection, [`${adoProjectBaseUrl(connection)}/_git/${
    connection.repositoryId
  }?version=GB${encodeURIComponent(branchName)}`])[0];
};

const workItemUrl = (connection: AzureLikeConnection, itemId: string): string => {
  return `${adoProjectBaseUrl(connection)}/_workitems/edit/${encodeURIComponent(itemId)}`;
};

const adoProjectBaseUrl = (connection: AzureLikeConnection): string => {
  if (connection.provider === "azure-devops") {
    return `https://dev.azure.com/${encodeURIComponent(
      connection.organization
    )}/${encodeURIComponent(connection.project)}`;
  }

  const baseUrl = trustedProviderBaseUrl(connection.serverUrl, {
    allowedHosts: dynamicAllowedHosts(connection.serverUrl),
    defaultBaseUrl: "",
    providerName: "Azure DevOps Server"
  });

  return `${baseUrl}/${encodeURIComponent(
    connection.collection
  )}/${encodeURIComponent(connection.project)}`;
};

const adoApiVersion = (connection: AzureLikeConnection): string => {
  return connection.provider === "azure-devops-server" ? connection.apiVersion ?? "7.1" : "7.1";
};

const adoPreviewApiVersion = (connection: AzureLikeConnection): string => {
  return `${adoApiVersion(connection)}-preview.4`;
};

const adoLinks = (
  connection: AzureLikeConnection | undefined,
  values: readonly (string | null | undefined)[]
): readonly string[] =>
  trustedProviderLinks(values, {
    allowedHosts: connection
      ? [...adoKnownHosts, ...dynamicAllowedHosts(adoProjectBaseUrl(connection))]
      : adoKnownHosts,
    providerName: "Azure DevOps"
  });

const optionalAdoUrl = (
  connection: AzureLikeConnection | undefined,
  value: string | undefined
): { readonly url?: string } => {
  const url = adoLinks(connection, [value])[0];
  return url ? { url } : {};
};

const adoKnownHosts = ["dev.azure.com", "*.visualstudio.com"];
