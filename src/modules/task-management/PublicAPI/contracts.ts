import type { TrackerProviderKind } from "@core/platform/TrackerProviderKind";

export type TaskPullRequestStateDto = "open" | "merged" | "abandoned" | "unknown";

export interface TaskAcceptanceCriteriaDto {
  readonly format: "html" | "markdown" | "plain";
  readonly content: string;
}

export interface TaskTrackerCapabilityFlagsDto {
  readonly canReadComments: boolean;
  readonly canWriteComments: boolean;
  readonly canReadPullRequests: boolean;
  readonly canReadCommits: boolean;
  readonly canReadBranches: boolean;
  readonly canPushDesignSpec: boolean;
  readonly canPushHandoffStatus: boolean;
}

export interface TaskProviderDataFreshnessDto {
  readonly isStale: boolean;
  readonly message: string;
  readonly providerUnreachable: boolean;
  readonly source: "provider" | "last-known";
}

export interface TaskPullRequestSummaryDto {
  readonly id: string;
  readonly title: string;
  readonly status: TaskPullRequestStateDto;
  readonly url?: string;
  readonly commitCount?: number;
}

export interface TaskCommitSummaryDto {
  readonly sha: string;
  readonly message: string;
  readonly author?: string;
  readonly authoredAt?: string;
  readonly url?: string;
}

export interface TaskBranchLinkDto {
  readonly name: string;
  readonly url?: string;
  readonly latestCommitSha?: string;
}

export interface TaskTrackerCommentDto {
  readonly id: string;
  readonly author?: string;
  readonly body: string;
  readonly createdAt?: string;
}

export interface TaskItemDto {
  readonly provider: TrackerProviderKind;
  readonly id: string;
  readonly key: string;
  readonly title: string;
  readonly state: string;
  readonly description?: string;
  readonly acceptanceCriteria?: TaskAcceptanceCriteriaDto;
  readonly sprint?: string;
  readonly handoffStatus?: string;
  readonly comments: readonly TaskTrackerCommentDto[];
  readonly pullRequests: readonly TaskPullRequestSummaryDto[];
  readonly commits: readonly TaskCommitSummaryDto[];
  readonly branches: readonly TaskBranchLinkDto[];
  readonly links: readonly string[];
  readonly capabilities: TaskTrackerCapabilityFlagsDto;
  readonly freshness?: TaskProviderDataFreshnessDto;
}

export interface TaskSprintCoverageDto {
  readonly provider: TrackerProviderKind;
  readonly sprintName: string;
  readonly totalItems: number;
  readonly linkedItems: number;
  readonly unlinkedItems: number;
  readonly coveragePercent: number;
  readonly freshness?: TaskProviderDataFreshnessDto;
}

export interface TaskDevelopmentFeedDto {
  readonly itemId: string;
  readonly pullRequests: readonly TaskPullRequestSummaryDto[];
  readonly commits: readonly TaskCommitSummaryDto[];
  readonly branches: readonly TaskBranchLinkDto[];
  readonly freshness?: TaskProviderDataFreshnessDto;
}

export interface TaskAcceptanceCriteriaReadModelDto {
  readonly label: "Acceptance Criteria";
  readonly content?: TaskAcceptanceCriteriaDto;
  readonly isEmpty: boolean;
}

export interface TaskPullRequestBadgeReadModelDto {
  readonly id: string;
  readonly label: string;
  readonly statusLabel: string;
  readonly ariaLabel: string;
}

export interface TaskDevelopmentStatusReadModelDto {
  readonly pullRequestBadges: readonly TaskPullRequestBadgeReadModelDto[];
  readonly commitMessages: readonly string[];
  readonly branchNames: readonly string[];
}

export type TaskFreshnessBadgeToneDto = "status" | "warning";

export interface TaskFreshnessBadgeReadModelDto {
  readonly label: string;
  readonly message: string;
  readonly tone: TaskFreshnessBadgeToneDto;
}

export interface TaskPanelReadModelDto {
  readonly item: TaskItemDto;
  readonly developmentFeed: TaskDevelopmentFeedDto;
  readonly acceptanceCriteria: TaskAcceptanceCriteriaReadModelDto;
  readonly developmentStatus: TaskDevelopmentStatusReadModelDto;
  readonly freshnessBadges: readonly TaskFreshnessBadgeReadModelDto[];
}

export type TaskNativeFieldPurposeDto =
  | "acceptanceCriteria"
  | "designSpec"
  | "handoffStatus"
  | "sprint"
  | "stagingUrl";

export interface TaskNativeFieldDescriptorDto {
  readonly allowedValues?: readonly string[];
  readonly custom: boolean;
  readonly id: string;
  readonly name: string;
  readonly readOnly?: boolean;
  readonly required?: boolean;
  readonly type: string;
}

export interface TaskNativeWorkflowStateDto {
  readonly category?: string;
  readonly color?: string;
  readonly id?: string;
  readonly name: string;
}

export interface TaskNativeFieldDiscoveryDto {
  readonly fields: readonly TaskNativeFieldDescriptorDto[];
  readonly provider: TrackerProviderKind;
  readonly suggestedMappings: Partial<Record<TaskNativeFieldPurposeDto, string>>;
  readonly workflowStates: readonly TaskNativeWorkflowStateDto[];
}

export type TaskOutboxEntryStatusDto =
  | "pending"
  | "retrying"
  | "succeeded"
  | "failed"
  | "discarded";

export interface TaskOutboxPayloadSummaryDto {
  readonly format: "redacted-json";
  readonly fieldPaths: readonly string[];
  readonly redactedFieldPaths: readonly string[];
  readonly sizeBytes: number;
}

export interface TaskQueuedWriteReadModelDto {
  readonly id: string;
  readonly operationLabel: string;
  readonly status: TaskOutboxEntryStatusDto;
  readonly statusLabel: string;
  readonly attemptLabel: string;
  readonly canRetry: boolean;
  readonly canDiscard: boolean;
  readonly lastError?: string;
  readonly nextAttemptAt?: string;
  readonly redactedFieldLabels: readonly string[];
  readonly safeDiagnostic: string;
}

export interface TaskOutboxReadModelDto {
  readonly entries: readonly TaskQueuedWriteReadModelDto[];
  readonly hasQueuedWrites: boolean;
  readonly openPluginToSyncMessage: string;
}

export type TaskAuditEventKindDto =
  | "link"
  | "comment"
  | "spec"
  | "status"
  | "qa"
  | "retry"
  | "discard";

export type TaskAuditMetadataValueDto =
  | string
  | number
  | boolean
  | null
  | readonly TaskAuditMetadataValueDto[]
  | {
      readonly [key: string]: TaskAuditMetadataValueDto;
    };

export type TaskAuditMetadataDto = Record<string, TaskAuditMetadataValueDto>;

export type TaskAuditTimelineToneDto = "info" | "success" | "warning";

export interface TaskLocalAuditTimelineEntryDto {
  readonly kind: TaskAuditEventKindDto;
  readonly kindLabel: string;
  readonly tone: TaskAuditTimelineToneDto;
  readonly occurredAt: string;
  readonly summary: string;
  readonly itemId?: string;
  readonly nodeId?: string;
  readonly correlationId: string;
  readonly metadata: TaskAuditMetadataDto;
  readonly safeDiagnostic: string;
}

export interface TaskLocalAuditTimelineDto {
  readonly fileKey: string;
  readonly entries: readonly TaskLocalAuditTimelineEntryDto[];
  readonly hasEntries: boolean;
}

export interface TaskRecordLocalAuditEventDto {
  readonly kind: TaskAuditEventKindDto;
  readonly fileKey?: string;
  readonly itemId?: string;
  readonly nodeId?: string;
  readonly correlationId: string;
  readonly occurredAt?: string;
  readonly summary: string;
  readonly metadata?: Record<string, unknown>;
}
