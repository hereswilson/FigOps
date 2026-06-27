
import type { ExternalTrackerConnection } from "../Domain/TrackerConnection";

export interface BitbucketPage<TItem> {
  readonly next?: string;
  readonly values?: readonly TItem[];
  readonly [key: string]: unknown;
}

export interface RepositoryParts {
  readonly owner: string;
  readonly repo: string;
}

export type GitHubIssueConnection = ExternalTrackerConnection & {
  readonly provider: "github" | "github-enterprise-cloud" | "github-enterprise-server";
};

export type GitLabIssueConnection = ExternalTrackerConnection & {
  readonly provider: "gitlab" | "gitlab-self-managed";
};

export type BitbucketIssueConnection = ExternalTrackerConnection & {
  readonly provider: "bitbucket-cloud";
};
