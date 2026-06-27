import type { TrackerProviderKind } from "@core/platform/TrackerProviderKind";

export type PullRequestState = "open" | "merged" | "abandoned" | "unknown";

export interface AcceptanceCriteria {
  readonly format: "html" | "markdown" | "plain";
  readonly content: string;
}

export interface TrackerCapabilityFlags {
  readonly canReadComments: boolean;
  readonly canWriteComments: boolean;
  readonly canReadPullRequests: boolean;
  readonly canReadCommits: boolean;
  readonly canReadBranches: boolean;
  readonly canPushDesignSpec: boolean;
  readonly canPushHandoffStatus: boolean;
}

export interface ProviderDataFreshness {
  readonly isStale: boolean;
  readonly message: string;
  readonly providerUnreachable: boolean;
  readonly source: "provider" | "last-known";
}

export interface PullRequestSummary {
  readonly id: string;
  readonly title: string;
  readonly status: PullRequestState;
  readonly url?: string;
  readonly commitCount?: number;
}

export interface CommitSummary {
  readonly sha: string;
  readonly message: string;
  readonly author?: string;
  readonly authoredAt?: string;
  readonly url?: string;
}

export interface BranchLink {
  readonly name: string;
  readonly url?: string;
  readonly latestCommitSha?: string;
}

export interface TrackerComment {
  readonly id: string;
  readonly author?: string;
  readonly body: string;
  readonly createdAt?: string;
}

export interface TrackedItem {
  readonly provider: TrackerProviderKind;
  readonly id: string;
  readonly key: string;
  readonly title: string;
  readonly state: string;
  readonly description?: string;
  readonly acceptanceCriteria?: AcceptanceCriteria;
  readonly sprint?: string;
  readonly handoffStatus?: string;
  readonly comments: readonly TrackerComment[];
  readonly pullRequests: readonly PullRequestSummary[];
  readonly commits: readonly CommitSummary[];
  readonly branches: readonly BranchLink[];
  readonly links: readonly string[];
  readonly capabilities: TrackerCapabilityFlags;
  readonly freshness?: ProviderDataFreshness;
}

export interface SprintCoverage {
  readonly provider: TrackerProviderKind;
  readonly sprintName: string;
  readonly totalItems: number;
  readonly linkedItems: number;
  readonly unlinkedItems: number;
  readonly coveragePercent: number;
  readonly freshness?: ProviderDataFreshness;
}

export interface DevelopmentFeed {
  readonly itemId: string;
  readonly pullRequests: readonly PullRequestSummary[];
  readonly commits: readonly CommitSummary[];
  readonly branches: readonly BranchLink[];
  readonly freshness?: ProviderDataFreshness;
}

export const createDefaultCapabilities = (
  overrides: Partial<TrackerCapabilityFlags> = {}
): TrackerCapabilityFlags => ({
  canReadComments: true,
  canWriteComments: false,
  canReadPullRequests: false,
  canReadCommits: false,
  canReadBranches: false,
  canPushDesignSpec: false,
  canPushHandoffStatus: false,
  ...overrides
});
