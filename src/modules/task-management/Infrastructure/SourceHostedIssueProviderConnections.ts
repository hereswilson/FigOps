
import {
  getCreateBitbucketIssueCommentUrl,
  getGetBitbucketIssueUrl,
  getListBitbucketComponentsUrl,
  getListBitbucketIssueCommentsUrl,
  getListBitbucketIssuesUrl,
  getListBitbucketMilestonesUrl,
  getListBitbucketVersionsUrl
} from "@generated/openapi/bitbucket-issues";
import {
  getCreateGitHubIssueCommentUrl,
  getGetGitHubIssueUrl,
  getListGitHubIssueCommentsUrl,
  getListGitHubIssuesUrl,
  getListGitHubLabelsUrl,
  getListGitHubMilestonesUrl
} from "@generated/openapi/github-issues";
import {
  getCreateGitLabIssueNoteUrl,
  getGetGitLabIssueUrl,
  getListGitLabIssueNotesUrl,
  getListGitLabIssuesUrl,
  getListGitLabLabelsUrl,
  getListGitLabMilestonesUrl
} from "@generated/openapi/gitlab-issues";
import { dynamicAllowedHosts } from "@core/platform/ProviderEndpointTrust";
import type { TrackerConnection } from "../Domain/TrackerConnection";
import {
  trustedProviderBaseUrl,
  trustedProviderLinks
} from "./ProviderContentTrust";
import type {
  BitbucketIssueConnection,
  GitHubIssueConnection,
  GitLabIssueConnection,
  RepositoryParts
} from "./SourceHostedIssueProviderTypes";

export const assertGitHub = (connection: TrackerConnection): GitHubIssueConnection => {
  if (
    connection.provider !== "github" &&
    connection.provider !== "github-enterprise-cloud" &&
    connection.provider !== "github-enterprise-server"
  ) {
    throw new Error("GitHubIssueTrackerAdapter received a non-GitHub connection.");
  }

  return connection as GitHubIssueConnection;
};

export const assertGitLab = (connection: TrackerConnection): GitLabIssueConnection => {
  if (connection.provider !== "gitlab" && connection.provider !== "gitlab-self-managed") {
    throw new Error("GitLabIssueTrackerAdapter received a non-GitLab connection.");
  }

  return connection as GitLabIssueConnection;
};

export const assertBitbucketCloud = (connection: TrackerConnection): BitbucketIssueConnection => {
  if (connection.provider !== "bitbucket-cloud") {
    throw new Error("BitbucketIssueTrackerAdapter received a non-Bitbucket Cloud connection.");
  }

  return connection as BitbucketIssueConnection;
};

export const repositoryParts = (
  connection: GitHubIssueConnection | BitbucketIssueConnection,
  label: string
): RepositoryParts => {
  const [owner, repo] = connection.profile.repository?.split("/") ?? [];
  if (!owner || !repo) {
    throw new Error(`${label} repository must be configured as owner/repository.`);
  }

  return { owner, repo };
};

export const encodedRepositoryParts = (repository: RepositoryParts): RepositoryParts => ({
  owner: encodeURIComponent(repository.owner),
  repo: encodeURIComponent(repository.repo)
});

export const githubIssuePath = (repository: RepositoryParts, issueNumber: string): string => {
  const encoded = encodedRepositoryParts(repository);
  return getGetGitHubIssueUrl(encoded.owner, encoded.repo, encodeURIComponent(issueNumber));
};

export const githubIssueCommentsPath = (repository: RepositoryParts, issueNumber: string): string => {
  const encoded = encodedRepositoryParts(repository);
  return getListGitHubIssueCommentsUrl(encoded.owner, encoded.repo, encodeURIComponent(issueNumber));
};

export const githubCreateIssueCommentPath = (
  repository: RepositoryParts,
  issueNumber: string
): string => {
  const encoded = encodedRepositoryParts(repository);
  return getCreateGitHubIssueCommentUrl(
    encoded.owner,
    encoded.repo,
    encodeURIComponent(issueNumber)
  );
};

export const githubIssueLabelsPath = (
  repository: RepositoryParts,
  issueNumber: string
): string => {
  const encoded = encodedRepositoryParts(repository);
  return `/repos/${encoded.owner}/${encoded.repo}/issues/${encodeURIComponent(issueNumber)}/labels`;
};

export const githubIssuesPath = (
  repository: RepositoryParts,
  params: { readonly labels: string; readonly per_page: number; readonly state: string }
): string => {
  const encoded = encodedRepositoryParts(repository);
  return getListGitHubIssuesUrl(encoded.owner, encoded.repo, params);
};

export const githubLabelsPath = (repository: RepositoryParts): string => {
  const encoded = encodedRepositoryParts(repository);
  return getListGitHubLabelsUrl(encoded.owner, encoded.repo, { per_page: 100 });
};

export const githubMilestonesPath = (repository: RepositoryParts): string => {
  const encoded = encodedRepositoryParts(repository);
  return getListGitHubMilestonesUrl(encoded.owner, encoded.repo, {
    state: "all",
    per_page: 100
  });
};

export const gitlabIssuePath = (connection: GitLabIssueConnection, issueIid: string): string =>
  getGetGitLabIssueUrl(encodedProject(connection), encodeURIComponent(issueIid));

export const gitlabIssueNotesPath = (connection: GitLabIssueConnection, issueIid: string): string =>
  getListGitLabIssueNotesUrl(encodedProject(connection), encodeURIComponent(issueIid));

export const gitlabCreateIssueNotePath = (
  connection: GitLabIssueConnection,
  issueIid: string
): string => getCreateGitLabIssueNoteUrl(encodedProject(connection), encodeURIComponent(issueIid));

export const gitlabIssuesPath = (
  connection: GitLabIssueConnection,
  params: { readonly iteration_title: string; readonly per_page: number }
): string => getListGitLabIssuesUrl(encodedProject(connection), params);

export const gitlabLabelsPath = (connection: GitLabIssueConnection): string =>
  getListGitLabLabelsUrl(encodedProject(connection), { per_page: 100 });

export const gitlabMilestonesPath = (connection: GitLabIssueConnection): string =>
  getListGitLabMilestonesUrl(encodedProject(connection), {
    state: "all",
    per_page: 100
  });

export const bitbucketIssuePath = (repository: RepositoryParts, issueId: string): string => {
  const encoded = encodedRepositoryParts(repository);
  return getGetBitbucketIssueUrl(encoded.owner, encoded.repo, encodeURIComponent(issueId));
};

export const bitbucketIssueCommentsPath = (repository: RepositoryParts, issueId: string): string => {
  const encoded = encodedRepositoryParts(repository);
  return getListBitbucketIssueCommentsUrl(
    encoded.owner,
    encoded.repo,
    encodeURIComponent(issueId)
  );
};

export const bitbucketCreateIssueCommentPath = (
  repository: RepositoryParts,
  issueId: string
): string => {
  const encoded = encodedRepositoryParts(repository);
  return getCreateBitbucketIssueCommentUrl(
    encoded.owner,
    encoded.repo,
    encodeURIComponent(issueId)
  );
};

export const bitbucketIssuesPath = (
  repository: RepositoryParts,
  params: { readonly pagelen: number; readonly q: string }
): string => {
  const encoded = encodedRepositoryParts(repository);
  return getListBitbucketIssuesUrl(encoded.owner, encoded.repo, params);
};

export const bitbucketComponentsPath = (repository: RepositoryParts): string => {
  const encoded = encodedRepositoryParts(repository);
  return getListBitbucketComponentsUrl(encoded.owner, encoded.repo);
};

export const bitbucketMilestonesPath = (repository: RepositoryParts): string => {
  const encoded = encodedRepositoryParts(repository);
  return getListBitbucketMilestonesUrl(encoded.owner, encoded.repo);
};

export const bitbucketVersionsPath = (repository: RepositoryParts): string => {
  const encoded = encodedRepositoryParts(repository);
  return getListBitbucketVersionsUrl(encoded.owner, encoded.repo);
};

export const githubHeaders = (connection: GitHubIssueConnection): Record<string, string> => ({
  Accept: "application/vnd.github+json",
  ...(connection.profile.token ? { Authorization: `Bearer ${connection.profile.token}` } : {}),
  "X-GitHub-Api-Version": connection.profile.apiVersion ?? "2022-11-28"
});

export const githubApiBaseUrl = (connection: GitHubIssueConnection): string =>
  trustedProviderBaseUrl(connection.profile.baseUrl, {
    allowedHosts:
      connection.provider === "github-enterprise-server"
        ? dynamicAllowedHosts(connection.profile.baseUrl)
        : ["api.github.com"],
    defaultBaseUrl: "https://api.github.com",
    providerName: "GitHub"
  });

export const gitlabHeaders = (connection: GitLabIssueConnection): Record<string, string> => ({
  Accept: "application/json",
  ...(connection.profile.token ? { "PRIVATE-TOKEN": connection.profile.token } : {})
});

export const gitlabApiBaseUrl = (connection: GitLabIssueConnection): string => {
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

export const encodedProject = (connection: GitLabIssueConnection): string => {
  const repository = connection.profile.repository;
  if (!repository) {
    throw new Error("GitLab project must be configured as a project ID or group/project path.");
  }

  return encodeURIComponent(repository);
};

export const bitbucketHeaders = (connection: BitbucketIssueConnection): Record<string, string> => ({
  Accept: "application/json",
  ...(connection.profile.token ? { Authorization: `Bearer ${connection.profile.token}` } : {})
});

export const bitbucketApiBaseUrl = (connection: BitbucketIssueConnection): string =>
  trustedProviderBaseUrl(connection.profile.baseUrl, {
    allowedHosts: ["api.bitbucket.org"],
    defaultBaseUrl: "https://api.bitbucket.org/2.0",
    providerName: "Bitbucket Cloud"
  });

export const githubHtmlBaseUrl = (connection: GitHubIssueConnection): string => {
  const baseUrl = githubApiBaseUrl(connection);
  if (baseUrl.includes("api.github.com")) {
    return "https://github.com";
  }

  return baseUrl.replace(/\/api\/v3$/i, "");
};

export const gitlabHtmlBaseUrl = (connection: GitLabIssueConnection): string => {
  const baseUrl = gitlabApiBaseUrl(connection);
  if (baseUrl === "https://gitlab.com/api/v4") {
    return "https://gitlab.com";
  }

  return baseUrl.replace(/\/api\/v4$/i, "");
};

export const bitbucketHtmlBaseUrl = (connection: BitbucketIssueConnection): string => {
  const baseUrl = bitbucketApiBaseUrl(connection);
  if (baseUrl.includes("api.bitbucket.org")) {
    return "https://bitbucket.org";
  }

  return baseUrl.replace(/\/2\.0$/i, "");
};

export const githubIssueLinks = (
  connection: GitHubIssueConnection,
  values: readonly (string | null | undefined)[]
): readonly string[] =>
  trustedProviderLinks(values, {
    allowedHosts: dynamicAllowedHosts(githubHtmlBaseUrl(connection)),
    providerName: "GitHub"
  });

export const gitlabIssueLinks = (
  connection: GitLabIssueConnection,
  values: readonly (string | null | undefined)[]
): readonly string[] =>
  trustedProviderLinks(values, {
    allowedHosts: dynamicAllowedHosts(gitlabHtmlBaseUrl(connection)),
    providerName: "GitLab"
  });

export const bitbucketIssueLinks = (
  connection: BitbucketIssueConnection,
  values: readonly (string | null | undefined)[]
): readonly string[] =>
  trustedProviderLinks(values, {
    allowedHosts: dynamicAllowedHosts(bitbucketHtmlBaseUrl(connection)),
    providerName: "Bitbucket Cloud"
  });

export const trustedBitbucketApiUrl = (value: string | null | undefined): string | undefined =>
  trustedProviderLinks([value], {
    allowedHosts: ["api.bitbucket.org"],
    providerName: "Bitbucket Cloud"
  })[0];
