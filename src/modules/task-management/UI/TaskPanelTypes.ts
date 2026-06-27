import type {
  TaskDevelopmentFeedDto,
  TaskFreshnessBadgeReadModelDto,
  TaskItemDto,
  TaskLocalAuditTimelineDto,
  TaskOutboxReadModelDto,
  TaskSprintCoverageDto
} from "../PublicAPI/contracts";

export type HandoffLifecycleOption =
  | "draft"
  | "ready"
  | "changed"
  | "implemented"
  | "blocked"
  | "needs-review";

export const handoffLifecycleLabels: Record<HandoffLifecycleOption, string> = {
  draft: "Draft",
  ready: "Ready for implementation",
  changed: "Changed since handoff",
  implemented: "Implemented",
  blocked: "Blocked",
  "needs-review": "Needs review"
};

export interface TaskActionBarDisabledActions {
  readonly loadCoverage: boolean;
  readonly pushSpec: boolean;
  readonly pushStatus: boolean;
  readonly syncCanvas: boolean;
}

export interface TaskPanelController {
  readonly auditTimeline: TaskLocalAuditTimelineDto;
  readonly branchName: string;
  readonly comment: string;
  readonly coverage: TaskSprintCoverageDto | null;
  readonly disabledActions: TaskActionBarDisabledActions;
  readonly feed: TaskDevelopmentFeedDto | null;
  readonly freshnessBadges: readonly TaskFreshnessBadgeReadModelDto[];
  readonly isBranchInputDisabled: boolean;
  readonly isBranchSubmitDisabled: boolean;
  readonly isCommentInputDisabled: boolean;
  readonly isCommentSubmitDisabled: boolean;
  readonly isFetchDisabled: boolean;
  readonly isLifecycleStateDisabled: boolean;
  readonly isLifecyclePushDisabled: boolean;
  readonly isLinkDisabled: boolean;
  readonly item: TaskItemDto | null;
  readonly itemId: string;
  readonly lifecycleState: HandoffLifecycleOption;
  readonly message: string;
  readonly onBranchChange: (value: string) => void;
  readonly onCommentChange: (value: string) => void;
  readonly onCopyAuditDiagnostics: (safeDiagnostic: string) => void;
  readonly onCopyQueuedDiagnostics: (safeDiagnostic: string) => void;
  readonly onDiscardQueuedWrite: (entryId: string) => void;
  readonly onFetch: () => void;
  readonly onItemIdChange: (value: string) => void;
  readonly onLifecycleStateChange: (value: HandoffLifecycleOption) => void;
  readonly onLinkSelection: () => void;
  readonly onLoadCoverage: () => void;
  readonly onPushLifecycle: () => void;
  readonly onPushSpec: () => void;
  readonly onPushStatus: () => void;
  readonly onRetryQueuedWrite: (entryId: string) => void;
  readonly onSprintNameChange: (value: string) => void;
  readonly onSubmitBranch: () => void;
  readonly onSubmitComment: () => void;
  readonly onSyncCanvas: () => void;
  readonly outboxReadModel: TaskOutboxReadModelDto;
  readonly pendingQueueEntryIds: ReadonlySet<string>;
  readonly sprintName: string;
}
