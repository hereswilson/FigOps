
import type {
  BitbucketIssueCommentDto,
  BitbucketNamedValueDto
} from "@generated/openapi/bitbucket-issues";
import type {
  GitHubIssueCommentDto,
  GitHubLabelDto,
  GitHubMilestoneDto
} from "@generated/openapi/github-issues";
import type {
  GitLabIssueNoteDto,
  GitLabLabelDto,
  GitLabMilestoneDto
} from "@generated/openapi/gitlab-issues";
import {
  type NativeFieldDescriptor,
  type NativeWorkflowState
} from "../Domain/NativeFieldDiscovery";
import {
  createDefaultCapabilities,
  type SprintCoverage,
  type TrackerComment,
  type TrackedItem
} from "../Domain/TrackedItem";
import {
  trustedProviderText,
  trustedShortProviderText
} from "./ProviderContentTrust";
import { calculateSprintCoverage } from "./SprintCoverageCalculator";

export const mapGitHubComment = (comment: GitHubIssueCommentDto): TrackerComment => ({
  id: String(comment.id ?? ""),
  author: comment.user?.login ? trustedShortProviderText(comment.user.login) : undefined,
  body: trustedProviderText(comment.body),
  createdAt: comment.created_at ? trustedShortProviderText(comment.created_at) : undefined
});

export const mapGitLabNote = (note: GitLabIssueNoteDto): TrackerComment => ({
  id: String(note.id ?? ""),
  author:
    note.author?.name ?? note.author?.username
      ? trustedShortProviderText(note.author?.name ?? note.author?.username)
      : undefined,
  body: trustedProviderText(note.body),
  createdAt: note.created_at ? trustedShortProviderText(note.created_at) : undefined
});

export const mapGitLabNotes = (notes: unknown): readonly TrackerComment[] => {
  const comments: TrackerComment[] = [];
  arrayOrEmpty<GitLabIssueNoteDto>(notes).forEach((note) => {
    if (!note.system) {
      comments.push(mapGitLabNote(note));
    }
  });

  return comments;
};

export const mapBitbucketComment = (comment: BitbucketIssueCommentDto): TrackerComment => ({
  id: String(comment.id ?? ""),
  author:
    comment.user?.display_name ?? comment.user?.nickname
      ? trustedShortProviderText(comment.user?.display_name ?? comment.user?.nickname)
      : undefined,
  body: trustedProviderText(comment.content?.raw ?? comment.content?.html),
  createdAt: comment.created_on ? trustedShortProviderText(comment.created_on) : undefined
});

export const trustedAllowedValues = (
  values: readonly (string | null | undefined)[]
): readonly string[] => values.flatMap((value) => (value ? [trustedShortProviderText(value)] : []));

export const githubNativeFields = (
  labels: readonly GitHubLabelDto[],
  milestones: readonly GitHubMilestoneDto[]
): readonly NativeFieldDescriptor[] => [
  { custom: false, id: "title", name: "Title", type: "string" },
  { custom: false, id: "body", name: "Body / Acceptance Criteria", type: "markdown" },
  { custom: false, id: "state", name: "State", type: "enum" },
  {
    allowedValues: trustedAllowedValues(labels.map((label) => label.name)),
    custom: false,
    id: "labels",
    name: "Labels / Handoff Status",
    type: "label[]"
  },
  {
    allowedValues: trustedAllowedValues(milestones.map((milestone) => milestone.title)),
    custom: false,
    id: "milestone",
    name: "Milestone / Sprint",
    type: "milestone"
  },
  { custom: false, id: "html_url", name: "Issue URL", type: "url" }
];

export const githubWorkflowStates = (): readonly NativeWorkflowState[] => [
  { category: "built-in", name: "open" },
  { category: "built-in", name: "closed" }
];

export const gitlabNativeFields = (
  labels: readonly GitLabLabelDto[],
  milestones: readonly GitLabMilestoneDto[]
): readonly NativeFieldDescriptor[] => [
  { custom: false, id: "title", name: "Title", type: "string" },
  { custom: false, id: "description", name: "Description / Acceptance Criteria", type: "markdown" },
  { custom: false, id: "state_event", name: "State", type: "enum" },
  {
    allowedValues: trustedAllowedValues(labels.map((label) => label.name)),
    custom: false,
    id: "labels",
    name: "Labels / Handoff Status",
    type: "label[]"
  },
  {
    allowedValues: trustedAllowedValues(milestones.map((milestone) => milestone.title)),
    custom: false,
    id: "milestone",
    name: "Milestone / Sprint",
    type: "milestone"
  },
  { custom: false, id: "iteration_title", name: "Iteration / Sprint", type: "iteration" },
  { custom: false, id: "web_url", name: "Issue URL", type: "url" }
];

export const gitlabWorkflowStates = (): readonly NativeWorkflowState[] => [
  { category: "built-in", name: "opened" },
  { category: "built-in", name: "closed" }
];

export const bitbucketNativeFields = (
  components: readonly BitbucketNamedValueDto[],
  milestones: readonly BitbucketNamedValueDto[],
  versions: readonly BitbucketNamedValueDto[]
): readonly NativeFieldDescriptor[] => [
  { custom: false, id: "title", name: "Title", type: "string" },
  { custom: false, id: "content.raw", name: "Description / Acceptance Criteria", type: "markdown" },
  { custom: false, id: "state", name: "State / Handoff Status", type: "enum" },
  { custom: false, id: "priority", name: "Priority", type: "enum" },
  { custom: false, id: "type", name: "Issue Type", type: "enum" },
  {
    allowedValues: trustedAllowedValues(components.map((component) => component.name)),
    custom: false,
    id: "component",
    name: "Component",
    type: "component"
  },
  {
    allowedValues: trustedAllowedValues(milestones.map((milestone) => milestone.name)),
    custom: false,
    id: "milestone",
    name: "Milestone / Sprint",
    type: "milestone"
  },
  {
    allowedValues: trustedAllowedValues(versions.map((version) => version.name)),
    custom: false,
    id: "version",
    name: "Version",
    type: "version"
  }
];

export const bitbucketWorkflowStates = (): readonly NativeWorkflowState[] => [
  { category: "built-in", name: "submitted" },
  { category: "built-in", name: "new" },
  { category: "built-in", name: "open" },
  { category: "built-in", name: "on hold" },
  { category: "terminal", name: "resolved" },
  { category: "terminal", name: "duplicate" },
  { category: "terminal", name: "invalid" },
  { category: "terminal", name: "wontfix" },
  { category: "terminal", name: "closed" }
];

export const issueTrackerCapabilities = () =>
  createDefaultCapabilities({
    canWriteComments: true,
    canPushDesignSpec: true,
    canPushHandoffStatus: true
  });

export const coverage = (
  provider: TrackedItem["provider"],
  sprintName: string,
  ids: readonly string[],
  linkedItemIds: readonly string[]
): SprintCoverage => calculateSprintCoverage(provider, sprintName, ids, linkedItemIds);

export const arrayOrEmpty = <TItem>(value: unknown): readonly TItem[] =>
  Array.isArray(value) ? (value as readonly TItem[]) : [];
