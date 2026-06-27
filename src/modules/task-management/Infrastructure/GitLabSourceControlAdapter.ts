import { Schema } from "effect";
import type { FetchLike } from "@core/http/FetchLike";
import { defaultFetch } from "@core/http/FetchLike";
import { EffectJsonHttpClient, defaultProviderRequestOptions } from "@core/http/EffectProviderHttp";
import { dynamicAllowedHosts } from "@core/platform/ProviderEndpointTrust";
import {
  getListMergeRequestsUrl,
  getListProjectBranchesUrl,
  getListProjectCommitsUrl,
  ListMergeRequestsState,
  type GitLabBranchDto,
  type GitLabCommitDto,
  type GitLabMergeRequestDto
} from "@generated/openapi/gitlab-source-control";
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

type GitLabConnection = ExternalSourceControlConnection & {
  readonly provider: "gitlab" | "gitlab-self-managed";
};

export class GitLabSourceControlAdapter implements ISourceControlReader {
  private readonly http: EffectJsonHttpClient;

  constructor(fetcher: FetchLike = defaultFetch) {
    this.http = new EffectJsonHttpClient(fetcher, "GitLab");
  }

  async getDevelopmentFeed(
    request: Parameters<ISourceControlReader["getDevelopmentFeed"]>[0]
  ): Promise<DevelopmentFeed> {
    const connection = assertGitLab(request.connection);
    const project = encodedProject(connection);
    const [mergeRequests, commits, branches] = await Promise.all([
      this.getJson<readonly GitLabMergeRequestDto[]>(
        connection,
        getListMergeRequestsUrl(project, {
          state: ListMergeRequestsState.all,
          per_page: 20
        }),
        GitLabMergeRequestListSchema
      ),
      this.getJson<readonly GitLabCommitDto[]>(
        connection,
        getListProjectCommitsUrl(project, { per_page: 20 }),
        GitLabCommitListSchema
      ),
      this.getJson<readonly GitLabBranchDto[]>(
        connection,
        getListProjectBranchesUrl(project, { per_page: 20 }),
        GitLabBranchListSchema
      )
    ]);

    return {
      itemId: request.itemId,
      pullRequests: arrayOrEmpty<GitLabMergeRequestDto>(mergeRequests).map((mergeRequest) =>
        mapMergeRequest(connection, mergeRequest)
      ),
      commits: arrayOrEmpty<GitLabCommitDto>(commits).map((commit) =>
        mapCommit(connection, commit)
      ),
      branches: arrayOrEmpty<GitLabBranchDto>(branches).flatMap((branch) =>
        mapBranch(connection, branch)
      )
    };
  }

  async linkBranch(
    request: Parameters<ISourceControlReader["linkBranch"]>[0]
  ): Promise<BranchLink> {
    const connection = assertGitLab(request.connection);

    return {
      name: request.branchName,
      url: gitlabBranchUrl(connection, request.branchName)
    };
  }

  private async getJson<TResponse>(
    connection: GitLabConnection,
    path: string,
    schema: Schema.Schema<TResponse, any, never>
  ): Promise<TResponse> {
    return this.http.getJsonDecoded(`${gitlabApiBaseUrl(connection)}${path}`, schema, {
      headers: gitlabHeaders(connection),
      ...defaultProviderRequestOptions
    });
  }
}

const GitLabMergeRequestResponseSchema = Schema.Struct({
  id: Schema.optional(Schema.Number),
  iid: Schema.optional(Schema.Number),
  title: Schema.optional(Schema.String),
  state: Schema.optional(Schema.String),
  web_url: Schema.optional(Schema.String)
});
const GitLabMergeRequestListSchema = Schema.Array(
  GitLabMergeRequestResponseSchema
) as Schema.Schema<readonly GitLabMergeRequestDto[], any, never>;

const GitLabCommitResponseSchema = Schema.Struct({
  id: Schema.optional(Schema.String),
  short_id: Schema.optional(Schema.String),
  title: Schema.optional(Schema.String),
  message: Schema.optional(Schema.String),
  author_name: Schema.optional(Schema.String),
  authored_date: Schema.optional(Schema.String),
  web_url: Schema.optional(Schema.String)
});
const GitLabCommitListSchema = Schema.Array(GitLabCommitResponseSchema) as Schema.Schema<
  readonly GitLabCommitDto[],
  any,
  never
>;

const GitLabBranchResponseSchema = Schema.Struct({
  name: Schema.optional(Schema.String),
  web_url: Schema.optional(Schema.String),
  commit: Schema.optional(
    Schema.Struct({
      id: Schema.optional(Schema.String)
    })
  )
});
const GitLabBranchListSchema = Schema.Array(GitLabBranchResponseSchema) as Schema.Schema<
  readonly GitLabBranchDto[],
  any,
  never
>;

const assertGitLab = (connection: SourceControlConnection): GitLabConnection => {
  if (connection.provider !== "gitlab" && connection.provider !== "gitlab-self-managed") {
    throw new Error("GitLabSourceControlAdapter received a non-GitLab connection.");
  }

  return connection as GitLabConnection;
};

const encodedProject = (connection: GitLabConnection): string => {
  const repository = connection.profile.repository;
  if (!repository) {
    throw new Error("GitLab project must be configured as a project ID or group/project path.");
  }

  return encodeURIComponent(repository);
};

const gitlabHeaders = (connection: GitLabConnection): Record<string, string> => ({
  Accept: "application/json",
  ...(connection.profile.token ? { "PRIVATE-TOKEN": connection.profile.token } : {})
});

const gitlabApiBaseUrl = (connection: GitLabConnection): string => {
  const baseUrl = trustedProviderBaseUrl(connection.profile.baseUrl, {
    allowedHosts:
      connection.provider === "gitlab-self-managed"
        ? dynamicAllowedHosts(connection.profile.baseUrl)
        : ["gitlab.com"],
    defaultBaseUrl: "https://gitlab.com",
    providerName: "GitLab"
  });
  return baseUrl.endsWith("/api/v4") ? baseUrl : `${baseUrl}/api/v4`;
};

const gitlabHtmlRepositoryUrl = (connection: GitLabConnection): string => {
  const repository = connection.profile.repository;
  if (!repository) {
    throw new Error("GitLab project must be configured as a project ID or group/project path.");
  }

  return `${gitlabHtmlBaseUrl(connection)}/${repository
    .split("/")
    .map(encodeURIComponent)
    .join("/")}`;
};

const gitlabHtmlBaseUrl = (connection: GitLabConnection): string => {
  const baseUrl = gitlabApiBaseUrl(connection);
  if (baseUrl === "https://gitlab.com/api/v4") {
    return "https://gitlab.com";
  }

  return baseUrl.replace(/\/api\/v4$/i, "");
};

const gitlabBranchUrl = (connection: GitLabConnection, branchName: string): string =>
  `${gitlabHtmlRepositoryUrl(connection)}/-/tree/${encodeURIComponent(branchName)}`;

const mapMergeRequest = (
  connection: GitLabConnection,
  mergeRequest: GitLabMergeRequestDto
): PullRequestSummary => ({
  id: String(mergeRequest.iid ?? mergeRequest.id ?? ""),
  title: trustedShortProviderText(mergeRequest.title),
  status: mapMergeRequestStatus(mergeRequest.state),
  ...optionalGitLabUrl(connection, mergeRequest.web_url)
});

const mapMergeRequestStatus = (state: string | undefined): PullRequestSummary["status"] => {
  switch (state) {
    case "opened":
      return "open";
    case "merged":
      return "merged";
    case "closed":
      return "abandoned";
    default:
      return "unknown";
  }
};

const mapCommit = (connection: GitLabConnection, commit: GitLabCommitDto): CommitSummary => ({
  sha: commit.id ?? commit.short_id ?? "",
  message: trustedProviderText(commit.message ?? commit.title),
  ...(commit.author_name ? { author: trustedShortProviderText(commit.author_name) } : {}),
  ...(commit.authored_date ? { authoredAt: trustedShortProviderText(commit.authored_date) } : {}),
  ...optionalGitLabUrl(connection, commit.web_url)
});

const mapBranch = (
  connection: GitLabConnection,
  branch: GitLabBranchDto
): readonly BranchLink[] => {
  if (!branch.name) {
    return [];
  }

  return [
    {
      name: trustedShortProviderText(branch.name),
      url: optionalGitLabUrl(connection, branch.web_url).url ?? gitlabBranchUrl(connection, branch.name),
      ...(branch.commit?.id ? { latestCommitSha: branch.commit.id } : {})
    }
  ];
};

const arrayOrEmpty = <TItem>(value: unknown): readonly TItem[] =>
  Array.isArray(value) ? (value as readonly TItem[]) : [];

const optionalGitLabUrl = (
  connection: GitLabConnection,
  value: string | undefined
): { readonly url?: string } => {
  const url = trustedProviderLinks([value], {
    allowedHosts: dynamicAllowedHosts(gitlabHtmlBaseUrl(connection)),
    providerName: "GitLab"
  })[0];
  return url ? { url } : {};
};
