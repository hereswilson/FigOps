import { BitbucketSourceControlAdapter } from "@modules/task-management/Infrastructure/BitbucketSourceControlAdapter";
import { GitHubSourceControlAdapter } from "@modules/task-management/Infrastructure/GitHubSourceControlAdapter";
import { GitLabSourceControlAdapter } from "@modules/task-management/Infrastructure/GitLabSourceControlAdapter";
import {
  BitbucketIssueTrackerAdapter,
  GitHubIssueTrackerAdapter,
  GitLabIssueTrackerAdapter
} from "@modules/task-management/Infrastructure/SourceHostedIssueTrackerAdapters";
import type { INativeFieldDiscovery } from "@modules/task-management/Domain/NativeFieldDiscovery";
import type {
  IHandoffStatusWriter,
  ISourceControlReader,
  ITaskCommentWriter,
  ITaskTrackerReader
} from "@modules/task-management/Domain/TaskPorts";
import {
  cached,
  cachedSourceControl,
  commentOnlyProvider,
  type TaskProviderBundle,
  type TaskProviderBundleContext,
  type TaskProviderBundleMap
} from "./TaskProviderBundle";

export const createSourceHostedProviderBundles = (
  context: TaskProviderBundleContext
): TaskProviderBundleMap => {
  const liveGitHub = new GitHubSourceControlAdapter();
  const liveGitLab = new GitLabSourceControlAdapter();
  const liveBitbucket = new BitbucketSourceControlAdapter();
  const liveGitHubIssues = new GitHubIssueTrackerAdapter();
  const liveGitLabIssues = new GitLabIssueTrackerAdapter();
  const liveBitbucketIssues = new BitbucketIssueTrackerAdapter();
  const cachedGitHub = cachedSourceControl(liveGitHub, context);
  const cachedGitLab = cachedSourceControl(liveGitLab, context);
  const cachedBitbucket = cachedSourceControl(liveBitbucket, context);
  const cachedGitHubIssues = cached(liveGitHubIssues, context);
  const cachedGitLabIssues = cached(liveGitLabIssues, context);
  const cachedBitbucketIssues = cached(liveBitbucketIssues, context);
  const githubProvider = sourceHostedIssueProvider(
    context,
    cachedGitHubIssues,
    liveGitHubIssues,
    cachedGitHub
  );
  const gitlabProvider = sourceHostedIssueProvider(
    context,
    cachedGitLabIssues,
    liveGitLabIssues,
    cachedGitLab
  );
  const bitbucketProvider = sourceHostedIssueProvider(
    context,
    cachedBitbucketIssues,
    liveBitbucketIssues,
    cachedBitbucket
  );

  return {
    github: githubProvider,
    "github-enterprise-cloud": githubProvider,
    "github-enterprise-server": githubProvider,
    gitlab: gitlabProvider,
    "gitlab-self-managed": gitlabProvider,
    "bitbucket-cloud": bitbucketProvider,
    "bitbucket-data-center": {
      reader: context.unsupportedTaskTracker,
      writer: context.unsupportedTaskTracker,
      sourceControl: cachedBitbucket
    }
  };
};

type SourceHostedIssueAdapter = ITaskTrackerReader &
  ITaskCommentWriter &
  IHandoffStatusWriter &
  INativeFieldDiscovery;

const sourceHostedIssueProvider = (
  context: TaskProviderBundleContext,
  reader: ITaskTrackerReader,
  writer: SourceHostedIssueAdapter,
  sourceControl: ISourceControlReader
): TaskProviderBundle => ({
  ...commentOnlyProvider(context, reader, writer, sourceControl, writer),
  fieldDiscovery: writer
});
