import { mergeDevelopmentFeed } from "../Domain/DevelopmentFeed";
import type {
  AcceptanceCriteria,
  DevelopmentFeed,
  ProviderDataFreshness,
  TrackedItem
} from "../Domain/TrackedItem";

export interface AcceptanceCriteriaReadModel {
  readonly label: "Acceptance Criteria";
  readonly content?: AcceptanceCriteria;
  readonly isEmpty: boolean;
}

export interface PullRequestBadgeReadModel {
  readonly id: string;
  readonly label: string;
  readonly statusLabel: string;
  readonly ariaLabel: string;
}

export interface DevelopmentStatusReadModel {
  readonly pullRequestBadges: readonly PullRequestBadgeReadModel[];
  readonly commitMessages: readonly string[];
  readonly branchNames: readonly string[];
}

export type FreshnessBadgeTone = "status" | "warning";

export interface FreshnessBadgeReadModel {
  readonly label: string;
  readonly message: string;
  readonly tone: FreshnessBadgeTone;
}

export interface TaskPanelReadModel {
  readonly item: TrackedItem;
  readonly developmentFeed: DevelopmentFeed;
  readonly acceptanceCriteria: AcceptanceCriteriaReadModel;
  readonly developmentStatus: DevelopmentStatusReadModel;
  readonly freshnessBadges: readonly FreshnessBadgeReadModel[];
}

export const buildTaskPanelReadModel = (
  item: TrackedItem,
  developmentFeed: DevelopmentFeed
): TaskPanelReadModel => {
  const mergedItem = mergeDevelopmentFeed(item, developmentFeed);

  return {
    item: mergedItem,
    developmentFeed,
    acceptanceCriteria: {
      label: "Acceptance Criteria",
      content: mergedItem.acceptanceCriteria,
      isEmpty: !mergedItem.acceptanceCriteria
    },
    developmentStatus: {
      pullRequestBadges: mergedItem.pullRequests.map((pullRequest) => ({
        id: pullRequest.id,
        label: `PR #${pullRequest.id}`,
        statusLabel: pullRequest.status,
        ariaLabel: `PR ${pullRequest.id} status ${pullRequest.status}${
          pullRequest.commitCount ? ` with ${pullRequest.commitCount} commits` : ""
        }`
      })),
      commitMessages: mergedItem.commits.map((commit) => commit.message),
      branchNames: mergedItem.branches.map((branch) => branch.name)
    },
    freshnessBadges: buildFreshnessBadges(item.freshness, developmentFeed.freshness)
  };
};

export const emptyDevelopmentFeed = (itemId: string): DevelopmentFeed => ({
  itemId,
  pullRequests: [],
  commits: [],
  branches: []
});

const buildFreshnessBadges = (
  taskFreshness: ProviderDataFreshness | undefined,
  sourceControlFreshness: ProviderDataFreshness | undefined
): readonly FreshnessBadgeReadModel[] =>
  [
    freshnessBadgeFor("Task data", taskFreshness),
    freshnessBadgeFor("Source control", sourceControlFreshness)
  ].filter((badge): badge is FreshnessBadgeReadModel => Boolean(badge));

const freshnessBadgeFor = (
  labelPrefix: string,
  freshness: ProviderDataFreshness | undefined
): FreshnessBadgeReadModel | null => {
  if (!freshness?.isStale && !freshness?.providerUnreachable) {
    return null;
  }

  return {
    label: `${labelPrefix} stale`,
    message: freshness.message,
    tone: freshness.providerUnreachable || freshness.isStale ? "warning" : "status"
  };
};
