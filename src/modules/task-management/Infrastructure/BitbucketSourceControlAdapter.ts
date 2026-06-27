import { Schema } from "effect";
import type { FetchLike } from "@core/http/FetchLike";
import { defaultFetch } from "@core/http/FetchLike";
import { EffectJsonHttpClient, defaultProviderRequestOptions } from "@core/http/EffectProviderHttp";
import { dynamicAllowedHosts } from "@core/platform/ProviderEndpointTrust";
import {
  getListCloudBranchesUrl,
  getListCloudCommitsUrl,
  getListCloudPullRequestsUrl,
  getListDataCenterBranchesUrl,
  getListDataCenterCommitsUrl,
  getListDataCenterPullRequestsUrl,
  ListDataCenterPullRequestsState,
  type BitbucketCloudBranchDto,
  type BitbucketCloudBranchPageDto,
  type BitbucketCloudCommitDto,
  type BitbucketCloudCommitPageDto,
  type BitbucketCloudPullRequestDto,
  type BitbucketCloudPullRequestPageDto,
  type BitbucketDataCenterBranchDto,
  type BitbucketDataCenterBranchPageDto,
  type BitbucketDataCenterCommitDto,
  type BitbucketDataCenterCommitPageDto,
  type BitbucketDataCenterPullRequestDto,
  type BitbucketDataCenterPullRequestPageDto
} from "@generated/openapi/bitbucket-source-control";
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

interface BitbucketPage<TItem> {
  readonly values?: TItem[];
  readonly [key: string]: unknown;
}

interface BitbucketCloudRepositoryParts {
  readonly workspace: string;
  readonly repoSlug: string;
}

interface BitbucketDataCenterRepositoryParts {
  readonly projectKey: string;
  readonly repoSlug: string;
}

type BitbucketConnection = ExternalSourceControlConnection & {
  readonly provider: "bitbucket-cloud" | "bitbucket-data-center";
};

export class BitbucketSourceControlAdapter implements ISourceControlReader {
  private readonly http: EffectJsonHttpClient;

  constructor(fetcher: FetchLike = defaultFetch) {
    this.http = new EffectJsonHttpClient(fetcher, "Bitbucket");
  }

  async getDevelopmentFeed(
    request: Parameters<ISourceControlReader["getDevelopmentFeed"]>[0]
  ): Promise<DevelopmentFeed> {
    const connection = assertBitbucket(request.connection);

    if (connection.provider === "bitbucket-cloud") {
      return this.getCloudDevelopmentFeed(request.itemId, connection);
    }

    return this.getDataCenterDevelopmentFeed(request.itemId, connection);
  }

  async linkBranch(
    request: Parameters<ISourceControlReader["linkBranch"]>[0]
  ): Promise<BranchLink> {
    const connection = assertBitbucket(request.connection);

    return {
      name: request.branchName,
      url:
        connection.provider === "bitbucket-cloud"
          ? bitbucketCloudBranchUrl(connection, request.branchName)
          : bitbucketDataCenterBranchUrl(connection, request.branchName)
    };
  }

  private async getCloudDevelopmentFeed(
    itemId: string,
    connection: BitbucketConnection
  ): Promise<DevelopmentFeed> {
    const repository = bitbucketCloudRepositoryParts(connection);
    const [pullRequests, commits, branches] = await Promise.all([
      this.getCloudPage<BitbucketCloudPullRequestDto>(
        connection,
        bitbucketCloudPullRequestsPath(repository),
        BitbucketCloudPullRequestPageSchema
      ),
      this.getCloudPage<BitbucketCloudCommitDto>(
        connection,
        getListCloudCommitsUrl(
          encodeURIComponent(repository.workspace),
          encodeURIComponent(repository.repoSlug),
          { pagelen: 20 }
        ),
        BitbucketCloudCommitPageSchema
      ),
      this.getCloudPage<BitbucketCloudBranchDto>(
        connection,
        getListCloudBranchesUrl(
          encodeURIComponent(repository.workspace),
          encodeURIComponent(repository.repoSlug),
          { pagelen: 20 }
        ),
        BitbucketCloudBranchPageSchema
      )
    ]);

    return {
      itemId,
      pullRequests: pullRequests.map(mapCloudPullRequest),
      commits: commits.map(mapCloudCommit),
      branches: branches.flatMap(mapCloudBranch)
    };
  }

  private async getDataCenterDevelopmentFeed(
    itemId: string,
    connection: BitbucketConnection
  ): Promise<DevelopmentFeed> {
    const repository = bitbucketDataCenterRepositoryParts(connection);
    const [pullRequests, commits, branches] = await Promise.all([
      this.getDataCenterPage<BitbucketDataCenterPullRequestDto>(
        connection,
        getListDataCenterPullRequestsUrl(
          encodeURIComponent(repository.projectKey),
          encodeURIComponent(repository.repoSlug),
          {
            state: ListDataCenterPullRequestsState.ALL,
            limit: 20
          }
        ),
        BitbucketDataCenterPullRequestPageSchema
      ),
      this.getDataCenterPage<BitbucketDataCenterCommitDto>(
        connection,
        getListDataCenterCommitsUrl(
          encodeURIComponent(repository.projectKey),
          encodeURIComponent(repository.repoSlug),
          { limit: 20 }
        ),
        BitbucketDataCenterCommitPageSchema
      ),
      this.getDataCenterPage<BitbucketDataCenterBranchDto>(
        connection,
        getListDataCenterBranchesUrl(
          encodeURIComponent(repository.projectKey),
          encodeURIComponent(repository.repoSlug),
          { limit: 20 }
        ),
        BitbucketDataCenterBranchPageSchema
      )
    ]);

    return {
      itemId,
      pullRequests: pullRequests.map((pullRequest) =>
        mapDataCenterPullRequest(connection, repository, pullRequest)
      ),
      commits: commits.map((commit) => mapDataCenterCommit(connection, repository, commit)),
      branches: branches.flatMap((branch) =>
        mapDataCenterBranch(connection, repository, branch)
      )
    };
  }

  private async getCloudPage<TItem>(
    connection: BitbucketConnection,
    path: string,
    schema: Schema.Schema<BitbucketPage<TItem>, any, never>
  ): Promise<readonly TItem[]> {
    const page = await this.http.getJsonDecoded(
      `${bitbucketCloudApiBaseUrl(connection)}${path}`,
      schema,
      {
        headers: bitbucketCloudHeaders(connection),
        ...defaultProviderRequestOptions
      }
    );
    return arrayOrEmpty<TItem>(page.values);
  }

  private async getDataCenterPage<TItem>(
    connection: BitbucketConnection,
    path: string,
    schema: Schema.Schema<BitbucketPage<TItem>, any, never>
  ): Promise<readonly TItem[]> {
    const page = await this.http.getJsonDecoded(
      `${bitbucketDataCenterBaseUrl(connection)}/rest/api/latest${path}`,
      schema,
      {
        headers: bitbucketDataCenterHeaders(connection),
        ...defaultProviderRequestOptions
      }
    );
    return arrayOrEmpty<TItem>(page.values);
  }
}

const OptionalStringLinkSchema = Schema.Struct({
  href: Schema.optional(Schema.String)
});

const BitbucketCloudPullRequestResponseSchema = Schema.Struct({
  id: Schema.optional(Schema.Union(Schema.Number, Schema.String)),
  title: Schema.optional(Schema.String),
  state: Schema.optional(Schema.String),
  links: Schema.optional(
    Schema.Struct({
      html: Schema.optional(OptionalStringLinkSchema)
    })
  )
});
const BitbucketCloudPullRequestPageSchema = Schema.Struct({
  values: Schema.optional(Schema.Array(BitbucketCloudPullRequestResponseSchema))
}) as Schema.Schema<BitbucketCloudPullRequestPageDto, any, never>;

const BitbucketCloudCommitResponseSchema = Schema.Struct({
  hash: Schema.optional(Schema.String),
  message: Schema.optional(Schema.String),
  date: Schema.optional(Schema.String),
  links: Schema.optional(
    Schema.Struct({
      html: Schema.optional(OptionalStringLinkSchema)
    })
  ),
  author: Schema.optional(
    Schema.Struct({
      raw: Schema.optional(Schema.String),
      user: Schema.optional(
        Schema.Struct({
          display_name: Schema.optional(Schema.String),
          nickname: Schema.optional(Schema.String)
        })
      )
    })
  )
});
const BitbucketCloudCommitPageSchema = Schema.Struct({
  values: Schema.optional(Schema.Array(BitbucketCloudCommitResponseSchema))
}) as Schema.Schema<BitbucketCloudCommitPageDto, any, never>;

const BitbucketCloudBranchResponseSchema = Schema.Struct({
  name: Schema.optional(Schema.String),
  links: Schema.optional(
    Schema.Struct({
      html: Schema.optional(OptionalStringLinkSchema)
    })
  ),
  target: Schema.optional(
    Schema.Struct({
      hash: Schema.optional(Schema.String)
    })
  )
});
const BitbucketCloudBranchPageSchema = Schema.Struct({
  values: Schema.optional(Schema.Array(BitbucketCloudBranchResponseSchema))
}) as Schema.Schema<BitbucketCloudBranchPageDto, any, never>;

const BitbucketDataCenterPullRequestResponseSchema = Schema.Struct({
  id: Schema.optional(Schema.Union(Schema.Number, Schema.String)),
  title: Schema.optional(Schema.String),
  state: Schema.optional(Schema.String)
});
const BitbucketDataCenterPullRequestPageSchema = Schema.Struct({
  values: Schema.optional(Schema.Array(BitbucketDataCenterPullRequestResponseSchema))
}) as Schema.Schema<BitbucketDataCenterPullRequestPageDto, any, never>;

const BitbucketDataCenterCommitResponseSchema = Schema.Struct({
  id: Schema.optional(Schema.String),
  displayId: Schema.optional(Schema.String),
  message: Schema.optional(Schema.String),
  authorTimestamp: Schema.optional(Schema.Number),
  author: Schema.optional(
    Schema.Struct({
      name: Schema.optional(Schema.String),
      displayName: Schema.optional(Schema.String),
      emailAddress: Schema.optional(Schema.String)
    })
  )
});
const BitbucketDataCenterCommitPageSchema = Schema.Struct({
  values: Schema.optional(Schema.Array(BitbucketDataCenterCommitResponseSchema))
}) as Schema.Schema<BitbucketDataCenterCommitPageDto, any, never>;

const BitbucketDataCenterBranchResponseSchema = Schema.Struct({
  displayId: Schema.optional(Schema.String),
  id: Schema.optional(Schema.String),
  latestCommit: Schema.optional(Schema.String)
});
const BitbucketDataCenterBranchPageSchema = Schema.Struct({
  values: Schema.optional(Schema.Array(BitbucketDataCenterBranchResponseSchema))
}) as Schema.Schema<BitbucketDataCenterBranchPageDto, any, never>;

const assertBitbucket = (connection: SourceControlConnection): BitbucketConnection => {
  if (connection.provider !== "bitbucket-cloud" && connection.provider !== "bitbucket-data-center") {
    throw new Error("BitbucketSourceControlAdapter received a non-Bitbucket connection.");
  }

  return connection as BitbucketConnection;
};

const bitbucketCloudRepositoryParts = (
  connection: BitbucketConnection
): BitbucketCloudRepositoryParts => {
  const [workspace, repoSlug] = connection.profile.repository?.split("/") ?? [];
  if (!workspace || !repoSlug) {
    throw new Error("Bitbucket Cloud repository must be configured as workspace/repository.");
  }

  return { workspace, repoSlug };
};

const bitbucketDataCenterRepositoryParts = (
  connection: BitbucketConnection
): BitbucketDataCenterRepositoryParts => {
  const [repositoryProject, repositorySlug] = connection.profile.repository?.split("/") ?? [];
  const projectKey = connection.profile.project ?? repositoryProject;
  const repoSlug = repositorySlug ?? connection.profile.repository;
  if (!projectKey || !repoSlug) {
    throw new Error(
      "Bitbucket Data Center repository must be configured as project/repository or with a separate project."
    );
  }

  return { projectKey, repoSlug };
};

const bitbucketCloudHeaders = (connection: BitbucketConnection): Record<string, string> => ({
  Accept: "application/json",
  ...(connection.profile.token ? { Authorization: `Bearer ${connection.profile.token}` } : {})
});

const bitbucketDataCenterHeaders = (
  connection: BitbucketConnection
): Record<string, string> => ({
  Accept: "application/json;charset=UTF-8",
  ...(connection.profile.token ? { Authorization: `Bearer ${connection.profile.token}` } : {})
});

const bitbucketCloudApiBaseUrl = (connection: BitbucketConnection): string =>
  trustedProviderBaseUrl(connection.profile.baseUrl, {
    allowedHosts: ["api.bitbucket.org"],
    defaultBaseUrl: "https://api.bitbucket.org/2.0",
    providerName: "Bitbucket Cloud"
  });

const bitbucketCloudHtmlRepositoryUrl = (connection: BitbucketConnection): string => {
  const repository = bitbucketCloudRepositoryParts(connection);
  return `${bitbucketCloudHtmlBaseUrl(connection)}/${encodeURIComponent(
    repository.workspace
  )}/${encodeURIComponent(repository.repoSlug)}`;
};

const bitbucketCloudHtmlBaseUrl = (connection: BitbucketConnection): string => {
  const baseUrl = bitbucketCloudApiBaseUrl(connection);
  if (baseUrl.includes("api.bitbucket.org")) {
    return "https://bitbucket.org";
  }

  return baseUrl.replace(/\/2\.0$/i, "");
};

const bitbucketCloudBranchUrl = (connection: BitbucketConnection, branchName: string): string =>
  `${bitbucketCloudHtmlRepositoryUrl(connection)}/branch/${encodeURIComponent(branchName)}`;

const bitbucketCloudPullRequestsPath = (
  repository: BitbucketCloudRepositoryParts
): string =>
  `${getListCloudPullRequestsUrl(
    encodeURIComponent(repository.workspace),
    encodeURIComponent(repository.repoSlug)
  )}?state=OPEN&state=MERGED&state=DECLINED&pagelen=20`;

const bitbucketDataCenterHtmlRepositoryUrl = (
  connection: BitbucketConnection,
  repository = bitbucketDataCenterRepositoryParts(connection)
): string =>
  `${bitbucketDataCenterBaseUrl(connection)}/projects/${encodeURIComponent(
    repository.projectKey
  )}/repos/${encodeURIComponent(repository.repoSlug)}`;

const bitbucketDataCenterBaseUrl = (connection: BitbucketConnection): string => {
  if (!connection.profile.baseUrl) {
    throw new Error("Bitbucket Data Center base URL is required.");
  }

  return trustedProviderBaseUrl(connection.profile.baseUrl, {
    allowedHosts: dynamicAllowedHosts(connection.profile.baseUrl),
    defaultBaseUrl: "",
    providerName: "Bitbucket Data Center"
  }).replace(/\/rest\/api\/latest$/i, "");
};

const bitbucketDataCenterBranchUrl = (
  connection: BitbucketConnection,
  branchName: string
): string => {
  const params = new URLSearchParams({ at: `refs/heads/${branchName}` });
  return `${bitbucketDataCenterHtmlRepositoryUrl(connection)}/browse?${params.toString()}`;
};

const mapCloudPullRequest = (
  pullRequest: BitbucketCloudPullRequestDto
): PullRequestSummary => ({
  id: String(pullRequest.id ?? ""),
  title: trustedShortProviderText(pullRequest.title),
  status: mapBitbucketPullRequestStatus(pullRequest.state),
  ...optionalBitbucketCloudUrl(pullRequest.links?.html?.href)
});

const mapCloudCommit = (commit: BitbucketCloudCommitDto): CommitSummary => ({
  sha: commit.hash ?? "",
  message: trustedProviderText(commit.message),
  ...(commit.author?.user?.display_name ?? commit.author?.user?.nickname ?? commit.author?.raw
    ? {
        author: trustedShortProviderText(
          commit.author?.user?.display_name ?? commit.author?.user?.nickname ?? commit.author?.raw
        )
      }
    : {}),
  ...(commit.date ? { authoredAt: trustedShortProviderText(commit.date) } : {}),
  ...optionalBitbucketCloudUrl(commit.links?.html?.href)
});

const mapCloudBranch = (branch: BitbucketCloudBranchDto): readonly BranchLink[] => {
  if (!branch.name) {
    return [];
  }

  return [
    {
      name: trustedShortProviderText(branch.name),
      ...optionalBitbucketCloudUrl(branch.links?.html?.href),
      ...(branch.target?.hash ? { latestCommitSha: branch.target.hash } : {})
    }
  ];
};

const mapDataCenterPullRequest = (
  connection: BitbucketConnection,
  repository: BitbucketDataCenterRepositoryParts,
  pullRequest: BitbucketDataCenterPullRequestDto
): PullRequestSummary => ({
  id: String(pullRequest.id ?? ""),
  title: trustedShortProviderText(pullRequest.title),
  status: mapBitbucketPullRequestStatus(pullRequest.state),
  ...(pullRequest.id
    ? {
        ...optionalBitbucketDataCenterUrl(connection, `${bitbucketDataCenterHtmlRepositoryUrl(
          connection,
          repository
        )}/pull-requests/${encodeURIComponent(String(pullRequest.id))}/overview`)
      }
    : {})
});

const mapDataCenterCommit = (
  connection: BitbucketConnection,
  repository: BitbucketDataCenterRepositoryParts,
  commit: BitbucketDataCenterCommitDto
): CommitSummary => {
  const sha = commit.id ?? commit.displayId ?? "";
  return {
    sha,
    message: trustedProviderText(commit.message),
    ...(commit.author?.displayName ?? commit.author?.name ?? commit.author?.emailAddress
      ? {
          author: trustedShortProviderText(
            commit.author?.displayName ?? commit.author?.name ?? commit.author?.emailAddress
          )
        }
      : {}),
    ...(typeof commit.authorTimestamp === "number"
      ? { authoredAt: new Date(commit.authorTimestamp).toISOString() }
      : {}),
    ...(sha
      ? {
          ...optionalBitbucketDataCenterUrl(connection, `${bitbucketDataCenterHtmlRepositoryUrl(
            connection,
            repository
          )}/commits/${encodeURIComponent(sha)}`)
        }
      : {})
  };
};

const mapDataCenterBranch = (
  connection: BitbucketConnection,
  repository: BitbucketDataCenterRepositoryParts,
  branch: BitbucketDataCenterBranchDto
): readonly BranchLink[] => {
  const name = branch.displayId ?? branch.id?.replace(/^refs\/heads\//, "");
  if (!name) {
    return [];
  }

  const params = new URLSearchParams({ at: `refs/heads/${name}` });
  return [
    {
      name: trustedShortProviderText(name),
      ...optionalBitbucketDataCenterUrl(
        connection,
        `${bitbucketDataCenterHtmlRepositoryUrl(connection, repository)}/browse?${params.toString()}`
      ),
      ...(branch.latestCommit ? { latestCommitSha: branch.latestCommit } : {})
    }
  ];
};

const mapBitbucketPullRequestStatus = (state: string | undefined): PullRequestSummary["status"] => {
  switch (state?.toUpperCase()) {
    case "OPEN":
      return "open";
    case "MERGED":
      return "merged";
    case "DECLINED":
    case "SUPERSEDED":
      return "abandoned";
    default:
      return "unknown";
  }
};

const arrayOrEmpty = <TItem>(value: unknown): readonly TItem[] =>
  Array.isArray(value) ? (value as readonly TItem[]) : [];

const optionalBitbucketCloudUrl = (value: string | undefined): { readonly url?: string } => {
  const url = trustedProviderLinks([value], {
    allowedHosts: ["bitbucket.org"],
    providerName: "Bitbucket Cloud"
  })[0];
  return url ? { url } : {};
};

const optionalBitbucketDataCenterUrl = (
  connection: BitbucketConnection,
  value: string | undefined
): { readonly url?: string } => {
  const url = trustedProviderLinks([value], {
    allowedHosts: dynamicAllowedHosts(bitbucketDataCenterBaseUrl(connection)),
    providerName: "Bitbucket Data Center"
  })[0];
  return url ? { url } : {};
};
