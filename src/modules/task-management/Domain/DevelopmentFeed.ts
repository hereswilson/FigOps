import type {
  DevelopmentFeed,
  PullRequestSummary,
  TrackedItem
} from "./TrackedItem";

export const mergeDevelopmentFeed = (item: TrackedItem, feed: DevelopmentFeed): TrackedItem => ({
  ...item,
  pullRequests: mergeById(item.pullRequests, feed.pullRequests),
  commits: mergeByKey(item.commits, feed.commits, (commit) => commit.sha),
  branches: mergeByKey(item.branches, feed.branches, (branch) => branch.name),
  capabilities: {
    ...item.capabilities,
    canReadPullRequests: item.capabilities.canReadPullRequests || feed.pullRequests.length > 0,
    canReadCommits: item.capabilities.canReadCommits || feed.commits.length > 0,
    canReadBranches: item.capabilities.canReadBranches || feed.branches.length > 0
  }
});

const mergeById = (
  base: readonly PullRequestSummary[],
  additions: readonly PullRequestSummary[]
): readonly PullRequestSummary[] => mergeByKey(base, additions, (item) => item.id);

const mergeByKey = <TItem>(
  base: readonly TItem[],
  additions: readonly TItem[],
  keyFor: (item: TItem) => string
): readonly TItem[] => {
  const seen = new Set<string>();
  const merged: TItem[] = [];

  for (const item of [...base, ...additions]) {
    const key = keyFor(item);
    if (seen.has(key)) continue;

    seen.add(key);
    merged.push(item);
  }

  return merged;
};
