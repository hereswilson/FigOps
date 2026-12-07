import { Schema } from "effect";
import type { FetchLike } from "@core/http/FetchLike";
import { defaultFetch } from "@core/http/FetchLike";
import { EffectJsonHttpClient, defaultProviderRequestOptions } from "@core/http/EffectProviderHttp";
import type {
  BitbucketIssueDto,
  BitbucketNamedValueDto
} from "@generated/openapi/bitbucket-issues";
import type {
  GitHubIssueCommentDto,
  GitHubIssueDto,
  GitHubLabelDto,
  GitHubMilestoneDto
} from "@generated/openapi/github-issues";
import type {
  GitLabIssueDto,
  GitLabLabelDto,
  GitLabMilestoneDto
} from "@generated/openapi/gitlab-issues";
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
  suggestNativeFieldMappingsWithFallbacks
} from "../Domain/NativeFieldDiscovery";
import type { SprintCoverage, TrackedItem } from "../Domain/TrackedItem";
import { ProviderPaginationBudget } from "./ProviderPaginationBudget";
import {
  assertBitbucketCloud,
  assertGitHub,
  assertGitLab,
  bitbucketApiBaseUrl,
  bitbucketComponentsPath,
  bitbucketCreateIssueCommentPath,
  bitbucketHeaders,
  bitbucketIssueCommentsPath,
  bitbucketIssueLinks,
  bitbucketIssuePath,
  bitbucketIssuesPath,
  bitbucketMilestonesPath,
  bitbucketVersionsPath,
  githubCreateIssueCommentPath,
  githubApiBaseUrl,
  githubHeaders,
  githubIssueCommentsPath,
  githubIssueLabelsPath,
  githubIssueLinks,
  githubIssuePath,
  githubIssuesPath,
  githubLabelsPath,
  githubMilestonesPath,
  gitlabCreateIssueNotePath,
  gitlabApiBaseUrl,
  gitlabHeaders,
  gitlabIssueLinks,
  gitlabIssueNotesPath,
  gitlabIssuePath,
  gitlabIssuesPath,
  gitlabLabelsPath,
  gitlabMilestonesPath,
  repositoryParts,
  trustedBitbucketApiUrl
} from "./SourceHostedIssueProviderConnections";
import {
  BitbucketCommentPageSchema,
  BitbucketIssuePageSchema,
  BitbucketIssueResponseSchema,
  BitbucketNamedValuePageSchema,
  GitHubCommentListSchema,
  GitHubIssueListSchema,
  GitHubIssueResponseSchema,
  GitHubLabelListSchema,
  GitHubMilestoneListSchema,
  GitLabIssueListSchema,
  GitLabIssueResponseSchema,
  GitLabLabelListSchema,
  GitLabMilestoneListSchema,
  GitLabNoteListSchema
} from "./SourceHostedIssueProviderSchemas";
import {
  arrayOrEmpty,
  bitbucketNativeFields,
  bitbucketWorkflowStates,
  coverage,
  githubNativeFields,
  githubWorkflowStates,
  gitlabNativeFields,
  gitlabWorkflowStates,
  issueTrackerCapabilities,
  mapBitbucketComment,
  mapGitHubComment,
  mapGitLabNotes
} from "./SourceHostedIssueProviderMapping";
import type {
  BitbucketIssueConnection,
  BitbucketPage,
  GitHubIssueConnection,
  GitLabIssueConnection
} from "./SourceHostedIssueProviderTypes";
import {
  trustedProviderText,
  trustedShortProviderText
} from "./ProviderContentTrust";

const collectNumberedIssuePages = async <TItem>(request: {
  readonly http: EffectJsonHttpClient;
  readonly url: string;
  readonly schema: Schema.Schema<readonly TItem[], any, never>;
  readonly headers: Record<string, string>;
  readonly provider: string;
}): Promise<readonly TItem[]> => {
  const budget = new ProviderPaginationBudget({
    operation: "sprint coverage",
    provider: request.provider
  });
  const url = new URL(request.url);
  const items: TItem[] = [];
  let pageNumber = 1;

  while (true) {
    budget.beforeFetch();
    const page = await request.http.getJsonDecoded(url.toString(), request.schema, {
      headers: request.headers,
      ...defaultProviderRequestOptions
    });
    items.push(...page);
    if (page.length < 100) return items;
    // Keep pagination on the validated endpoint, never a provider-returned URL.
    url.searchParams.set("page", String(++pageNumber));
  }
};

export class GitHubIssueTrackerAdapter
  implements ITaskTrackerReader, ITaskCommentWriter, IHandoffStatusWriter, INativeFieldDiscovery
{
  private readonly http: EffectJsonHttpClient;

  constructor(fetcher: FetchLike = defaultFetch) {
    this.http = new EffectJsonHttpClient(fetcher, "GitHub");
  }

  async fetchTrackedItem(request: FetchTrackedItemRequest): Promise<TrackedItem> {
    const connection = assertGitHub(request.connection);
    const repository = repositoryParts(connection, "GitHub");
    const [issue, comments] = await Promise.all([
      this.getJson(
        connection,
        githubIssuePath(repository, request.itemId),
        GitHubIssueResponseSchema
      ),
      this.getJson<readonly GitHubIssueCommentDto[]>(
        connection,
        githubIssueCommentsPath(repository, request.itemId),
        GitHubCommentListSchema
      )
    ]);
    const description = issue.body ? trustedProviderText(issue.body) : undefined;

    return {
      provider: connection.provider,
      id: String(issue.number ?? request.itemId),
      key: String(issue.number ?? request.itemId),
      title: trustedShortProviderText(issue.title),
      state: trustedShortProviderText(issue.state),
      description,
      ...(description
        ? { acceptanceCriteria: { format: "markdown" as const, content: description } }
        : {}),
      ...(issue.milestone?.title ? { sprint: trustedShortProviderText(issue.milestone.title) } : {}),
      comments: arrayOrEmpty<GitHubIssueCommentDto>(comments).map(mapGitHubComment),
      pullRequests: [],
      commits: [],
      branches: [],
      links: githubIssueLinks(connection, [issue.html_url]),
      capabilities: issueTrackerCapabilities()
    };
  }

  async getSprintCoverage(request: SprintCoverageRequest): Promise<SprintCoverage> {
    const connection = assertGitHub(request.connection);
    const repository = repositoryParts(connection, "GitHub");
    const issues = await collectNumberedIssuePages<GitHubIssueDto>({
      http: this.http,
      url: `${githubApiBaseUrl(connection)}${githubIssuesPath(repository, {
        state: "all",
        labels: request.sprintName,
        per_page: 100
      })}`,
      schema: GitHubIssueListSchema,
      headers: githubHeaders(connection),
      provider: "GitHub"
    });
    const issueIds = arrayOrEmpty<GitHubIssueDto>(issues).flatMap((issue) =>
      issue.pull_request ? [] : [String(issue.number ?? issue.id ?? "")]
    );

    return coverage("github", request.sprintName, issueIds, request.linkedItemIds);
  }

  async addComment(request: Parameters<ITaskCommentWriter["addComment"]>[0]): Promise<boolean> {
    const connection = assertGitHub(request.connection);
    const repository = repositoryParts(connection, "GitHub");
    await this.postJson(connection, githubCreateIssueCommentPath(repository, request.itemId), {
      body: request.markdownMessage
    });
    return true;
  }

  async pushHandoffStatus(
    request: Parameters<IHandoffStatusWriter["pushHandoffStatus"]>[0]
  ): Promise<boolean> {
    const connection = assertGitHub(request.connection);
    const repository = repositoryParts(connection, "GitHub");
    await this.postJson(connection, githubIssueLabelsPath(repository, request.itemId), {
      labels: [trustedShortProviderText(request.status)]
    });
    return true;
  }

  async discoverNativeFields(request: DiscoverNativeFieldsRequest): Promise<NativeFieldDiscovery> {
    const connection = assertGitHub(request.connection);
    const repository = repositoryParts(connection, "GitHub");
    const [labels, milestones] = await Promise.all([
      this.getJson<readonly GitHubLabelDto[]>(
        connection,
        githubLabelsPath(repository),
        GitHubLabelListSchema
      ),
      this.getJson<readonly GitHubMilestoneDto[]>(
        connection,
        githubMilestonesPath(repository),
        GitHubMilestoneListSchema
      )
    ]);
    const fields = githubNativeFields(labels, milestones);

    return {
      fields,
      provider: connection.provider,
      suggestedMappings: suggestNativeFieldMappingsWithFallbacks(fields, {
        acceptanceCriteria: ["body"],
        handoffStatus: ["labels"],
        sprint: ["milestone"]
      }),
      workflowStates: githubWorkflowStates()
    };
  }

  private async getJson<TResponse>(
    connection: GitHubIssueConnection,
    path: string,
    schema: Schema.Schema<TResponse, any, never>
  ): Promise<TResponse> {
    return this.http.getJsonDecoded(
      `${githubApiBaseUrl(connection)}${path}`,
      schema,
      {
        headers: githubHeaders(connection),
        ...defaultProviderRequestOptions
      }
    );
  }

  private async postJson(
    connection: GitHubIssueConnection,
    path: string,
    body: unknown
  ): Promise<void> {
    await this.http.requestOk(
      `${githubApiBaseUrl(connection)}${path}`,
      {
        method: "POST",
        headers: {
          ...githubHeaders(connection),
          "Content-Type": "application/json"
        },
        body,
        ...defaultProviderRequestOptions
      }
    );
  }
}

export class GitLabIssueTrackerAdapter
  implements ITaskTrackerReader, ITaskCommentWriter, IHandoffStatusWriter, INativeFieldDiscovery
{
  private readonly http: EffectJsonHttpClient;

  constructor(fetcher: FetchLike = defaultFetch) {
    this.http = new EffectJsonHttpClient(fetcher, "GitLab");
  }

  async fetchTrackedItem(request: FetchTrackedItemRequest): Promise<TrackedItem> {
    const connection = assertGitLab(request.connection);
    const [issue, notes] = await Promise.all([
      this.getJson(connection, gitlabIssuePath(connection, request.itemId), GitLabIssueResponseSchema),
      this.getJson(connection, gitlabIssueNotesPath(connection, request.itemId), GitLabNoteListSchema)
    ]);
    const description = issue.description ? trustedProviderText(issue.description) : undefined;
    const sprint = issue.iteration?.title ?? issue.milestone?.title;

    return {
      provider: connection.provider,
      id: String(issue.iid ?? request.itemId),
      key: String(issue.iid ?? request.itemId),
      title: trustedShortProviderText(issue.title),
      state: trustedShortProviderText(issue.state),
      description,
      ...(description
        ? { acceptanceCriteria: { format: "markdown" as const, content: description } }
        : {}),
      ...(sprint ? { sprint: trustedShortProviderText(sprint) } : {}),
      comments: mapGitLabNotes(notes),
      pullRequests: [],
      commits: [],
      branches: [],
      links: gitlabIssueLinks(connection, [issue.web_url]),
      capabilities: issueTrackerCapabilities()
    };
  }

  async getSprintCoverage(request: SprintCoverageRequest): Promise<SprintCoverage> {
    const connection = assertGitLab(request.connection);
    const issues = await collectNumberedIssuePages<GitLabIssueDto>({
      http: this.http,
      url: `${gitlabApiBaseUrl(connection)}${gitlabIssuesPath(connection, {
        iteration_title: request.sprintName,
        per_page: 100
      })}`,
      schema: GitLabIssueListSchema,
      headers: gitlabHeaders(connection),
      provider: "GitLab"
    });
    const issueIds = arrayOrEmpty<GitLabIssueDto>(issues).map((issue) =>
      String(issue.iid ?? issue.id ?? "")
    );

    return coverage(connection.provider, request.sprintName, issueIds, request.linkedItemIds);
  }

  async addComment(request: Parameters<ITaskCommentWriter["addComment"]>[0]): Promise<boolean> {
    const connection = assertGitLab(request.connection);
    await this.postJson(connection, gitlabCreateIssueNotePath(connection, request.itemId), {
      body: request.markdownMessage
    });
    return true;
  }

  async pushHandoffStatus(
    request: Parameters<IHandoffStatusWriter["pushHandoffStatus"]>[0]
  ): Promise<boolean> {
    const connection = assertGitLab(request.connection);
    await this.putJson(connection, gitlabIssuePath(connection, request.itemId), {
      add_labels: trustedShortProviderText(request.status)
    });
    return true;
  }

  async discoverNativeFields(request: DiscoverNativeFieldsRequest): Promise<NativeFieldDiscovery> {
    const connection = assertGitLab(request.connection);
    const [labels, milestones] = await Promise.all([
      this.getJson<readonly GitLabLabelDto[]>(
        connection,
        gitlabLabelsPath(connection),
        GitLabLabelListSchema
      ),
      this.getJson<readonly GitLabMilestoneDto[]>(
        connection,
        gitlabMilestonesPath(connection),
        GitLabMilestoneListSchema
      )
    ]);
    const fields = gitlabNativeFields(labels, milestones);

    return {
      fields,
      provider: connection.provider,
      suggestedMappings: suggestNativeFieldMappingsWithFallbacks(fields, {
        acceptanceCriteria: ["description"],
        handoffStatus: ["labels"],
        sprint: ["milestone"]
      }),
      workflowStates: gitlabWorkflowStates()
    };
  }

  private async getJson<TResponse>(
    connection: GitLabIssueConnection,
    path: string,
    schema: Schema.Schema<TResponse, any, never>
  ): Promise<TResponse> {
    return this.http.getJsonDecoded(
      `${gitlabApiBaseUrl(connection)}${path}`,
      schema,
      {
        headers: gitlabHeaders(connection),
        ...defaultProviderRequestOptions
      }
    );
  }

  private async postJson(
    connection: GitLabIssueConnection,
    path: string,
    body: unknown
  ): Promise<void> {
    await this.http.requestOk(
      `${gitlabApiBaseUrl(connection)}${path}`,
      {
        method: "POST",
        headers: {
          ...gitlabHeaders(connection),
          "Content-Type": "application/json"
        },
        body,
        ...defaultProviderRequestOptions
      }
    );
  }

  private async putJson(
    connection: GitLabIssueConnection,
    path: string,
    body: unknown
  ): Promise<void> {
    await this.http.requestOk(
      `${gitlabApiBaseUrl(connection)}${path}`,
      {
        method: "PUT",
        headers: {
          ...gitlabHeaders(connection),
          "Content-Type": "application/json"
        },
        body,
        ...defaultProviderRequestOptions
      }
    );
  }
}

export class BitbucketIssueTrackerAdapter
  implements ITaskTrackerReader, ITaskCommentWriter, IHandoffStatusWriter, INativeFieldDiscovery
{
  private readonly http: EffectJsonHttpClient;

  constructor(fetcher: FetchLike = defaultFetch) {
    this.http = new EffectJsonHttpClient(fetcher, "Bitbucket");
  }

  async fetchTrackedItem(request: FetchTrackedItemRequest): Promise<TrackedItem> {
    const connection = assertBitbucketCloud(request.connection);
    const repository = repositoryParts(connection, "Bitbucket");
    const [issue, comments] = await Promise.all([
      this.getJson(
        connection,
        bitbucketIssuePath(repository, request.itemId),
        BitbucketIssueResponseSchema
      ),
      this.getPage(
        connection,
        bitbucketIssueCommentsPath(repository, request.itemId),
        BitbucketCommentPageSchema
      )
    ]);
    const description = issue.content?.raw ? trustedProviderText(issue.content.raw) : undefined;

    return {
      provider: "bitbucket-cloud",
      id: String(issue.id ?? request.itemId),
      key: String(issue.id ?? request.itemId),
      title: trustedShortProviderText(issue.title),
      state: trustedShortProviderText(issue.state),
      description,
      ...(description
        ? { acceptanceCriteria: { format: "markdown" as const, content: description } }
        : {}),
      ...(issue.milestone?.name ? { sprint: trustedShortProviderText(issue.milestone.name) } : {}),
      comments: comments.map(mapBitbucketComment),
      pullRequests: [],
      commits: [],
      branches: [],
      links: bitbucketIssueLinks(connection, [issue.links?.html?.href]),
      capabilities: issueTrackerCapabilities()
    };
  }

  async getSprintCoverage(request: SprintCoverageRequest): Promise<SprintCoverage> {
    const connection = assertBitbucketCloud(request.connection);
    const repository = repositoryParts(connection, "Bitbucket");
    const issues = await this.getPage<BitbucketIssueDto>(
      connection,
      bitbucketIssuesPath(repository, {
        q: `milestone.name = "${request.sprintName}"`,
        pagelen: 100
      }),
      BitbucketIssuePageSchema
    );
    const issueIds = issues.map((issue) => String(issue.id ?? ""));

    return coverage("bitbucket-cloud", request.sprintName, issueIds, request.linkedItemIds);
  }

  async addComment(request: Parameters<ITaskCommentWriter["addComment"]>[0]): Promise<boolean> {
    const connection = assertBitbucketCloud(request.connection);
    const repository = repositoryParts(connection, "Bitbucket");
    await this.postJson(connection, bitbucketCreateIssueCommentPath(repository, request.itemId), {
      content: {
        raw: request.markdownMessage
      }
    });
    return true;
  }

  async pushHandoffStatus(
    request: Parameters<IHandoffStatusWriter["pushHandoffStatus"]>[0]
  ): Promise<boolean> {
    const connection = assertBitbucketCloud(request.connection);
    const repository = repositoryParts(connection, "Bitbucket");
    await this.putJson(connection, bitbucketIssuePath(repository, request.itemId), {
      state: trustedShortProviderText(request.status)
    });
    return true;
  }

  async discoverNativeFields(request: DiscoverNativeFieldsRequest): Promise<NativeFieldDiscovery> {
    const connection = assertBitbucketCloud(request.connection);
    const repository = repositoryParts(connection, "Bitbucket");
    const [components, milestones, versions] = await Promise.all([
      this.getPage<BitbucketNamedValueDto>(
        connection,
        bitbucketComponentsPath(repository),
        BitbucketNamedValuePageSchema
      ),
      this.getPage<BitbucketNamedValueDto>(
        connection,
        bitbucketMilestonesPath(repository),
        BitbucketNamedValuePageSchema
      ),
      this.getPage<BitbucketNamedValueDto>(
        connection,
        bitbucketVersionsPath(repository),
        BitbucketNamedValuePageSchema
      )
    ]);
    const fields = bitbucketNativeFields(components, milestones, versions);

    return {
      fields,
      provider: "bitbucket-cloud",
      suggestedMappings: suggestNativeFieldMappingsWithFallbacks(fields, {
        acceptanceCriteria: ["content.raw"],
        handoffStatus: ["state"],
        sprint: ["milestone"]
      }),
      workflowStates: bitbucketWorkflowStates()
    };
  }

  private async getJson<TResponse>(
    connection: BitbucketIssueConnection,
    path: string,
    schema: Schema.Schema<TResponse, any, never>
  ): Promise<TResponse> {
    return this.http.getJsonDecoded(
      `${bitbucketApiBaseUrl(connection)}${path}`,
      schema,
      {
        headers: bitbucketHeaders(connection),
        ...defaultProviderRequestOptions
      }
    );
  }

  private async getPage<TItem>(
    connection: BitbucketIssueConnection,
    path: string,
    schema: Schema.Schema<BitbucketPage<TItem>, any, never>
  ): Promise<readonly TItem[]> {
    const budget = new ProviderPaginationBudget({
      operation: "page list",
      provider: "Bitbucket Cloud"
    });
    const items: TItem[] = [];
    let url: string | undefined = `${bitbucketApiBaseUrl(connection)}${path}`;

    while (url) {
      budget.beforeFetch();
      const page = await this.http.getJsonDecoded(url, schema, {
        headers: bitbucketHeaders(connection),
        ...defaultProviderRequestOptions
      });
      items.push(...arrayOrEmpty<TItem>(page.values));
      const next = trustedBitbucketApiUrl(page.next);
      budget.recordCursor(next);
      url = next ?? undefined;
    }

    return items;
  }

  private async postJson(
    connection: BitbucketIssueConnection,
    path: string,
    body: unknown
  ): Promise<void> {
    await this.http.requestOk(
      `${bitbucketApiBaseUrl(connection)}${path}`,
      {
        method: "POST",
        headers: {
          ...bitbucketHeaders(connection),
          "Content-Type": "application/json"
        },
        body,
        ...defaultProviderRequestOptions
      }
    );
  }

  private async putJson(
    connection: BitbucketIssueConnection,
    path: string,
    body: unknown
  ): Promise<void> {
    await this.http.requestOk(
      `${bitbucketApiBaseUrl(connection)}${path}`,
      {
        method: "PUT",
        headers: {
          ...bitbucketHeaders(connection),
          "Content-Type": "application/json"
        },
        body,
        ...defaultProviderRequestOptions
      }
    );
  }
}
