import { Schema } from "effect";
import type { FetchLike } from "@core/http/FetchLike";
import { defaultFetch } from "@core/http/FetchLike";
import { EffectJsonHttpClient, defaultProviderRequestOptions } from "@core/http/EffectProviderHttp";
import { dynamicAllowedHosts } from "@core/platform/ProviderEndpointTrust";
import {
  getListBranchesUrl,
  getListCommitsUrl,
  getListPullRequestsUrl,
  ListPullRequestsState,
  type GitHubBranchDto,
  type GitHubCommitDto,
  type GitHubPullRequestDto
} from "@generated/openapi/github-source-control";
import type { ISourceControlReader } from "../Domain/TaskPorts";
import type {
  BranchLink,
  CommitSummary,
  DevelopmentFeed,
  PullRequestSummary
} from "../Domain/TrackedItem";
import type {
  ExternalSourceControlConnection,
  SourceControlConnection
} from "../Domain/TrackerConnection";
import {
  trustedProviderBaseUrl,
  trustedProviderLinks,
  trustedProviderText,
  trustedShortProviderText
} from "./ProviderContentTrust";

interface GitHubRepositoryParts {
  readonly owner: string;
  readonly repo: string;
}

type GitHubConnection = ExternalSourceControlConnection & {
  readonly provider: "github" | "github-enterprise-cloud" | "github-enterprise-server";
};

export class GitHubSourceControlAdapter implements ISourceControlReader {
  private readonly http: EffectJsonHttpClient;

  constructor(fetcher: FetchLike = defaultFetch) {
    this.http = new EffectJsonHttpClient(fetcher, "GitHub");
  }

  async getDevelopmentFeed(
    request: Parameters<ISourceControlReader["getDevelopmentFeed"]>[0]
  ): Promise<DevelopmentFeed> {
    const connection = assertGitHub(request.connection);
    const repository = repositoryParts(connection);
    const [pullRequests, commits, branches] = await Promise.all([
      this.getJson<readonly GitHubPullRequestDto[]>(
        connection,
        getListPullRequestsUrl(repository.owner, repository.repo, {
          state: ListPullRequestsState.all,
          per_page: 20
        }),
        GitHubPullRequestListSchema
      ),
      this.getJson(
        connection,
        getListCommitsUrl(repository.owner, repository.repo, { per_page: 20 }),
        GitHubCommitListSchema
      ),
      this.getJson(
        connection,
        getListBranchesUrl(repository.owner, repository.repo, { per_page: 20 }),
        GitHubBranchListSchema
      )
    ]);

    return {
      itemId: request.itemId,
      pullRequests: arrayOrEmpty<GitHubPullRequestDto>(pullRequests).map((pullRequest) =>
        mapPullRequest(connection, pullRequest)
      ),
      commits: arrayOrEmpty<GitHubCommitDto>(commits).map((commit) =>
        mapCommit(connection, commit)
      ),
      branches: arrayOrEmpty<GitHubBranchDto>(branches).flatMap((branch) =>
        mapBranch(connection, branch)
      )
    };
  }

  async linkBranch(
    request: Parameters<ISourceControlReader["linkBranch"]>[0]
  ): Promise<BranchLink> {
    const connection = assertGitHub(request.connection);

    return {
      name: request.branchName,
      url: githubBranchUrl(connection, request.branchName)
    };
  }

  private async getJson<TResponse>(
    connection: GitHubConnection,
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
}

const GitHubPullRequestResponseSchema = Schema.Struct({
  number: Schema.optional(Schema.Number),
  title: Schema.optional(Schema.String),
  state: Schema.optional(Schema.String),
  merged_at: Schema.optional(Schema.Union(Schema.String, Schema.Null)),
  html_url: Schema.optional(Schema.String),
  commits: Schema.optional(Schema.Number)
});
const GitHubPullRequestListSchema = Schema.Array(
  GitHubPullRequestResponseSchema
) as Schema.Schema<readonly GitHubPullRequestDto[], any, never>;

const GitHubCommitResponseSchema = Schema.Struct({
  sha: Schema.optional(Schema.String),
  html_url: Schema.optional(Schema.String),
  commit: Schema.optional(
    Schema.Struct({
      message: Schema.optional(Schema.String),
      author: Schema.optional(
        Schema.Struct({
          name: Schema.optional(Schema.String),
          date: Schema.optional(Schema.String)
        })
      )
    })
  ),
  author: Schema.optional(
    Schema.Union(
      Schema.Struct({
        login: Schema.optional(Schema.String)
      }),
      Schema.Null
    )
  )
});
const GitHubCommitListSchema = Schema.Array(GitHubCommitResponseSchema) as Schema.Schema<
  readonly GitHubCommitDto[],
  any,
  never
>;

const GitHubBranchResponseSchema = Schema.Struct({
  name: Schema.optional(Schema.String),
  commit: Schema.optional(
    Schema.Struct({
      sha: Schema.optional(Schema.String)
    })
  )
});
const GitHubBranchListSchema = Schema.Array(GitHubBranchResponseSchema) as Schema.Schema<
  readonly GitHubBranchDto[],
  any,
  never
>;

const assertGitHub = (connection: SourceControlConnection): GitHubConnection => {
  if (
    connection.provider !== "github" &&
    connection.provider !== "github-enterprise-cloud" &&
    connection.provider !== "github-enterprise-server"
  ) {
    throw new Error("GitHubSourceControlAdapter received a non-GitHub connection.");
  }

  return connection as GitHubConnection;
};

const repositoryParts = (connection: GitHubConnection): GitHubRepositoryParts => {
  const [owner, repo] = connection.profile.repository?.split("/") ?? [];
  if (!owner || !repo) {
    throw new Error("GitHub repository must be configured as owner/repo.");
  }

  return { owner, repo };
};

const githubHeaders = (connection: GitHubConnection): Record<string, string> => ({
  Accept: "application/vnd.github+json",
  ...(connection.profile.token ? { Authorization: `Bearer ${connection.profile.token}` } : {}),
  "X-GitHub-Api-Version": connection.profile.apiVersion ?? "2022-11-28"
});

const githubApiBaseUrl = (connection: GitHubConnection): string =>
  trustedProviderBaseUrl(connection.profile.baseUrl, {
    allowedHosts:
      connection.provider === "github-enterprise-server"
        ? dynamicAllowedHosts(connection.profile.baseUrl)
        : ["api.github.com"],
    defaultBaseUrl: "https://api.github.com",
    providerName: "GitHub"
  });

const githubHtmlRepositoryUrl = (connection: GitHubConnection): string => {
  const repository = repositoryParts(connection);
  return `${githubHtmlBaseUrl(connection)}/${encodeURIComponent(repository.owner)}/${encodeURIComponent(
    repository.repo
  )}`;
};

const githubHtmlBaseUrl = (connection: GitHubConnection): string => {
  const baseUrl = githubApiBaseUrl(connection);
  if (baseUrl.includes("api.github.com")) {
    return "https://github.com";
  }

  return baseUrl.replace(/\/api\/v3$/i, "");
};

const githubBranchUrl = (connection: GitHubConnection, branchName: string): string =>
  `${githubHtmlRepositoryUrl(connection)}/tree/${encodeURIComponent(branchName)}`;

const mapPullRequest = (
  connection: GitHubConnection,
  pullRequest: GitHubPullRequestDto
): PullRequestSummary => ({
  id: String(pullRequest.number ?? ""),
  title: trustedShortProviderText(pullRequest.title),
  status: mapPullRequestStatus(pullRequest),
  ...optionalGithubUrl(connection, pullRequest.html_url),
  ...(typeof pullRequest.commits === "number" ? { commitCount: pullRequest.commits } : {})
});

const mapPullRequestStatus = (
  pullRequest: GitHubPullRequestDto
): PullRequestSummary["status"] => {
  if (pullRequest.merged_at) {
    return "merged";
  }

  switch (pullRequest.state) {
    case "open":
      return "open";
    case "closed":
      return "abandoned";
    default:
      return "unknown";
  }
};

const mapCommit = (connection: GitHubConnection, commit: GitHubCommitDto): CommitSummary => ({
  sha: commit.sha ?? "",
  message: trustedProviderText(commit.commit?.message),
  ...(commit.commit?.author?.name ?? commit.author?.login
    ? { author: trustedShortProviderText(commit.commit?.author?.name ?? commit.author?.login) }
    : {}),
  ...(commit.commit?.author?.date
    ? { authoredAt: trustedShortProviderText(commit.commit.author.date) }
    : {}),
  ...optionalGithubUrl(connection, commit.html_url)
});

const mapBranch = (
  connection: GitHubConnection,
  branch: GitHubBranchDto
): readonly BranchLink[] => {
  if (!branch.name) {
    return [];
  }

  return [
    {
      name: trustedShortProviderText(branch.name),
      url: githubBranchUrl(connection, branch.name),
      ...(branch.commit?.sha ? { latestCommitSha: branch.commit.sha } : {})
    }
  ];
};

const arrayOrEmpty = <TItem>(value: unknown): readonly TItem[] =>
  Array.isArray(value) ? (value as readonly TItem[]) : [];

const optionalGithubUrl = (
  connection: GitHubConnection,
  value: string | undefined
): { readonly url?: string } => {
  const url = trustedProviderLinks([value], {
    allowedHosts: dynamicAllowedHosts(githubHtmlBaseUrl(connection)),
    providerName: "GitHub"
  })[0];
  return url ? { url } : {};
};
