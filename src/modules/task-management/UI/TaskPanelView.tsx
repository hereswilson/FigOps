import { Clipboard, GitBranch, Link, MessageSquare, RefreshCw, Send, Trash2 } from "lucide-react";
import { VirtualList, type VirtualListItemProps } from "@core/ui/VirtualList";
import type {
  TaskDevelopmentFeedDto,
  TaskFreshnessBadgeReadModelDto,
  TaskItemDto,
  TaskLocalAuditTimelineDto,
  TaskLocalAuditTimelineEntryDto,
  TaskOutboxReadModelDto,
  TaskQueuedWriteReadModelDto,
  TaskSprintCoverageDto
} from "../PublicAPI/contracts";
import { RichTextContent } from "./RichTextContent";
import type {
  HandoffLifecycleOption,
  TaskActionBarDisabledActions,
  TaskPanelController
} from "./TaskPanelTypes";
import { handoffLifecycleLabels } from "./TaskPanelTypes";

export const TaskPanelView = ({
  controller
}: {
  readonly controller: TaskPanelController;
}) => {
  const {
    auditTimeline,
    branchName,
    comment,
    coverage,
    disabledActions,
    feed,
    freshnessBadges,
    isBranchInputDisabled,
    isBranchSubmitDisabled,
    isCommentInputDisabled,
    isCommentSubmitDisabled,
    isFetchDisabled,
    isLifecycleStateDisabled,
    isLifecyclePushDisabled,
    isLinkDisabled,
    item,
    itemId,
    lifecycleState,
    message,
    onBranchChange,
    onCommentChange,
    onCopyAuditDiagnostics,
    onCopyQueuedDiagnostics,
    onDiscardQueuedWrite,
    onFetch,
    onItemIdChange,
    onLifecycleStateChange,
    onLinkSelection,
    onLoadCoverage,
    onPushLifecycle,
    onPushSpec,
    onPushStatus,
    onRetryQueuedWrite,
    onSprintNameChange,
    onSubmitBranch,
    onSubmitComment,
    onSyncCanvas,
    outboxReadModel,
    pendingQueueEntryIds,
    sprintName
  } = controller;
  const hasTicketContext = itemId.trim().length > 0 || item !== null;
  const hasCoverageContext = sprintName.trim().length > 0 || coverage !== null;
  const hasTaskActionContext = hasTicketContext || hasCoverageContext;

  return (
    <section className="panel">
      <TaskPanelHeader
        isFetchDisabled={isFetchDisabled}
        isLinkDisabled={isLinkDisabled}
        onFetch={onFetch}
        onLinkSelection={onLinkSelection}
      />
      <TaskLookupFields
        itemId={itemId}
        onItemIdChange={onItemIdChange}
        onSprintNameChange={onSprintNameChange}
        sprintName={sprintName}
      />
      {item && <TrackedItemSummary item={item} />}
      {freshnessBadges.length > 0 && <ProviderFreshnessStatus badges={freshnessBadges} />}
      {hasTaskActionContext ? (
        <TaskActionBar
          disabledActions={disabledActions}
          onLoadCoverage={onLoadCoverage}
          onPushSpec={onPushSpec}
          onPushStatus={onPushStatus}
          onSyncCanvas={onSyncCanvas}
          showCoverageAction={hasCoverageContext}
          showWriteActions={hasTicketContext}
        />
      ) : (
        <TaskActionsLockedNotice />
      )}
      {hasTicketContext && (
        <HandoffLifecycleControl
          isStateDisabled={isLifecycleStateDisabled}
          isPushDisabled={isLifecyclePushDisabled}
          lifecycleState={lifecycleState}
          onLifecycleStateChange={onLifecycleStateChange}
          onPush={onPushLifecycle}
        />
      )}
      {outboxReadModel.hasQueuedWrites && (
        <LocalSyncQueue
          onCopyDiagnostics={onCopyQueuedDiagnostics}
          model={outboxReadModel}
          onDiscard={onDiscardQueuedWrite}
          onRetry={onRetryQueuedWrite}
          pendingEntryIds={pendingQueueEntryIds}
        />
      )}
      {auditTimeline.hasEntries && (
        <LocalAuditTimeline
          model={auditTimeline}
          onCopyDiagnostics={onCopyAuditDiagnostics}
        />
      )}
      {coverage && <SprintCoverageMeter coverage={coverage} />}
      {hasTicketContext && (
        <>
          <CommentComposer
            comment={comment}
            isInputDisabled={isCommentInputDisabled}
            isSubmitDisabled={isCommentSubmitDisabled}
            onChange={onCommentChange}
            onSubmit={onSubmitComment}
          />
          <BranchLinker
            branchName={branchName}
            isInputDisabled={isBranchInputDisabled}
            isSubmitDisabled={isBranchSubmitDisabled}
            onChange={onBranchChange}
            onSubmit={onSubmitBranch}
          />
        </>
      )}
      {feed && <CommitFeed feed={feed} />}
      <p
        aria-label="Task panel feedback"
        aria-live="polite"
        className="notice"
        role="status"
      >
        {message}
      </p>
    </section>
  );
};

const TaskPanelHeader = ({
  isFetchDisabled,
  isLinkDisabled,
  onFetch,
  onLinkSelection
}: {
  readonly isFetchDisabled: boolean;
  readonly isLinkDisabled: boolean;
  readonly onFetch: () => void;
  readonly onLinkSelection: () => void;
}) => (
  <div className="panel-header">
    <h2>Linked task</h2>
    <div className="toolbar">
      <button
        className="button-primary"
        type="button"
        onClick={onFetch}
        title="Fetch tracked item"
        disabled={isFetchDisabled}
      >
        <RefreshCw size={16} />
        Fetch task
      </button>
      <button
        type="button"
        onClick={onLinkSelection}
        title="Link current selection"
        disabled={isLinkDisabled}
      >
        <Link size={16} />
        Link
      </button>
    </div>
  </div>
);

const TaskLookupFields = ({
  itemId,
  onItemIdChange,
  onSprintNameChange,
  sprintName
}: {
  readonly itemId: string;
  readonly onItemIdChange: (value: string) => void;
  readonly onSprintNameChange: (value: string) => void;
  readonly sprintName: string;
}) => (
  <div className="field-grid">
    <label>
      Ticket ID / Key
      <input
        placeholder="Example: ADO-123"
        value={itemId}
        onChange={(event) => onItemIdChange(event.target.value)}
      />
    </label>
    <label>
      Sprint
      <input
        placeholder="Example: Sprint 12"
        value={sprintName}
        onChange={(event) => onSprintNameChange(event.target.value)}
      />
    </label>
  </div>
);

const TrackedItemSummary = ({ item }: { readonly item: TaskItemDto }) => (
  <article className="stack">
    <div className="status-row">
      <strong>{item.key}</strong>
      <span className="status-badge" aria-label={`Tracked item state ${item.state}`}>
        {item.state}
      </span>
      <span
        className="status-badge"
        aria-label={`Handoff status ${item.handoffStatus ?? "No handoff status"}`}
      >
        {item.handoffStatus ?? "No handoff status"}
      </span>
    </div>
    <h3>{item.title}</h3>
    <AcceptanceCriteriaSection item={item} />
    <DevelopmentStatusSection item={item} />
  </article>
);

const AcceptanceCriteriaSection = ({ item }: { readonly item: TaskItemDto }) => (
  <section>
    <h4>Acceptance Criteria</h4>
    {item.acceptanceCriteria ? (
      <RichTextContent
        content={item.acceptanceCriteria.content}
        format={item.acceptanceCriteria.format}
      />
    ) : (
      <p className="muted">No acceptance criteria found.</p>
    )}
  </section>
);

const DevelopmentStatusSection = ({ item }: { readonly item: TaskItemDto }) => (
  <section>
    <h4>Development Status</h4>
    {item.pullRequests.length > 0 ? (
      <VirtualList
        ariaLabel="Linked pull requests"
        estimateSize={() => 48}
        getKey={(pr) => pr.id}
        itemComponent={PullRequestListItem}
        items={item.pullRequests}
      />
    ) : (
      <ul className="dense-list">
        <li>No pull requests linked.</li>
      </ul>
    )}
  </section>
);

const PullRequestListItem = ({
  item
}: VirtualListItemProps<TaskItemDto["pullRequests"][number], undefined>) => (
  <div className="status-row">
    <span>PR #{item.id}</span>
    <span
      className={`status-badge status-badge-${item.status}`}
      aria-label={`PR ${item.id} status ${item.status}${
        item.commitCount ? ` with ${item.commitCount} commits` : ""
      }`}
    >
      {item.status}
      {item.commitCount ? ` (${item.commitCount} commits)` : ""}
    </span>
  </div>
);

const TaskActionBar = ({
  disabledActions,
  onLoadCoverage,
  onPushSpec,
  onPushStatus,
  onSyncCanvas,
  showCoverageAction,
  showWriteActions
}: {
  readonly disabledActions: TaskActionBarDisabledActions;
  readonly onLoadCoverage: () => void;
  readonly onPushSpec: () => void;
  readonly onPushStatus: () => void;
  readonly onSyncCanvas: () => void;
  readonly showCoverageAction: boolean;
  readonly showWriteActions: boolean;
}) => (
  <div className="toolbar split">
    {showCoverageAction ? (
      <button type="button" onClick={onLoadCoverage} disabled={disabledActions.loadCoverage}>
        <RefreshCw size={16} />
        Coverage
      </button>
    ) : null}
    {showWriteActions ? (
      <>
        <button type="button" onClick={onPushStatus} disabled={disabledActions.pushStatus}>
          <Send size={16} />
          Status
        </button>
        <button type="button" onClick={onPushSpec} disabled={disabledActions.pushSpec}>
          <Send size={16} />
          Spec
        </button>
        <button type="button" onClick={onSyncCanvas} disabled={disabledActions.syncCanvas}>
          <RefreshCw size={16} />
          Canvas
        </button>
      </>
    ) : null}
  </div>
);

const TaskActionsLockedNotice = () => (
  <details className="compact-disclosure task-actions-locked">
    <summary>Task actions unlock after a ticket or sprint is entered.</summary>
    <p className="muted">
      Enter a ticket for writes, comments, branches, and status. Enter a sprint for coverage.
    </p>
  </details>
);

const ProviderFreshnessStatus = ({
  badges
}: {
  readonly badges: readonly TaskFreshnessBadgeReadModelDto[];
}) => (
  <section aria-label="Provider data freshness" className="stack" role="status">
    <div className="status-row">
      {badges.map((badge) => (
        <span className={`status-badge notice-${badge.tone}`} key={badge.label}>
          {badge.label}
        </span>
      ))}
    </div>
    {badges.map((badge) => (
      <p className="notice" key={badge.message}>
        {badge.message} Open plugin to sync when provider access is restored.
      </p>
    ))}
  </section>
);

const HandoffLifecycleControl = ({
  isStateDisabled,
  isPushDisabled,
  lifecycleState,
  onLifecycleStateChange,
  onPush
}: {
  readonly isStateDisabled: boolean;
  readonly isPushDisabled: boolean;
  readonly lifecycleState: HandoffLifecycleOption;
  readonly onLifecycleStateChange: (value: HandoffLifecycleOption) => void;
  readonly onPush: () => void;
}) => (
  <section aria-label="Handoff status" className="stack">
    <div className="status-row">
      <h4>Handoff Status</h4>
      <span className="status-badge">{handoffLifecycleLabels[lifecycleState]}</span>
    </div>
    <div className="field-grid">
      <label>
        Status
        <select
          disabled={isStateDisabled}
          onChange={(event) =>
            onLifecycleStateChange(event.target.value as HandoffLifecycleOption)
          }
          value={lifecycleState}
        >
          <option value="draft">Draft</option>
          <option value="ready">Ready for implementation</option>
          <option value="changed">Changed since handoff</option>
          <option value="implemented">Implemented</option>
          <option value="blocked">Blocked</option>
          <option value="needs-review">Needs review</option>
        </select>
      </label>
      <button type="button" onClick={onPush} disabled={isPushDisabled}>
        <Send size={16} />
        Push status
      </button>
    </div>
  </section>
);

const LocalSyncQueue = ({
  model,
  onCopyDiagnostics,
  onDiscard,
  onRetry,
  pendingEntryIds
}: {
  readonly model: TaskOutboxReadModelDto;
  readonly onCopyDiagnostics: (safeDiagnostic: string) => void;
  readonly onDiscard: (entryId: string) => void;
  readonly onRetry: (entryId: string) => void;
  readonly pendingEntryIds: ReadonlySet<string>;
}) => (
  <section aria-label="Pending sync" className="stack">
    <div className="status-row">
      <h4>Pending Sync</h4>
      <span className="status-badge">
        {model.entries.length === 1
          ? "1 item needs attention"
          : `${model.entries.length} items need attention`}
      </span>
    </div>
    <p className="notice">{model.openPluginToSyncMessage}</p>
    <LocalSyncQueueItemsList
      entries={model.entries}
      onCopyDiagnostics={onCopyDiagnostics}
      onDiscard={onDiscard}
      onRetry={onRetry}
      pendingEntryIds={pendingEntryIds}
    />
  </section>
);

const LocalSyncQueueItem = ({
  entry,
  onCopyDiagnostics,
  onDiscard,
  onRetry,
  pendingEntryIds
}: {
  readonly entry: TaskQueuedWriteReadModelDto;
  readonly onCopyDiagnostics: (safeDiagnostic: string) => void;
  readonly onDiscard: (entryId: string) => void;
  readonly onRetry: (entryId: string) => void;
  readonly pendingEntryIds: ReadonlySet<string>;
}) => (
  <div className="stack">
    <div className="status-row">
      <strong>{entry.operationLabel}</strong>
      <span className={`status-badge status-badge-${entry.status}`}>{entry.statusLabel}</span>
      <span className="status-badge">{entry.attemptLabel}</span>
    </div>
    {entry.lastError ? <p className="notice notice-error">{entry.lastError}</p> : null}
    {entry.nextAttemptAt ? <p className="muted">Next retry after {entry.nextAttemptAt}</p> : null}
    {entry.redactedFieldLabels.length > 0 ? (
      <p className="muted">Redacted fields: {entry.redactedFieldLabels.join(", ")}</p>
    ) : null}
    {pendingEntryIds.has(entry.id) ? <p className="muted">Sync action in progress.</p> : null}
    <div className="toolbar">
      <button
        aria-label={`Copy safe diagnostics ${entry.id}`}
        className="button-secondary"
        onClick={() => onCopyDiagnostics(entry.safeDiagnostic)}
        title="Copy safe diagnostics"
        type="button"
      >
        <Clipboard size={16} />
        Copy
      </button>
      <button
        aria-label={`Retry pending sync ${entry.id}`}
        className="button-secondary"
        disabled={!entry.canRetry || pendingEntryIds.has(entry.id)}
        onClick={() => onRetry(entry.id)}
        title="Retry pending sync"
        type="button"
      >
        <RefreshCw size={16} />
        Retry
      </button>
      <button
        aria-label={`Discard pending sync ${entry.id}`}
        className="button-secondary"
        disabled={!entry.canDiscard || pendingEntryIds.has(entry.id)}
        onClick={() => onDiscard(entry.id)}
        title="Discard pending sync"
        type="button"
      >
        <Trash2 size={16} />
        Discard
      </button>
    </div>
  </div>
);

const LocalAuditTimeline = ({
  model,
  onCopyDiagnostics
}: {
  readonly model: TaskLocalAuditTimelineDto;
  readonly onCopyDiagnostics: (safeDiagnostic: string) => void;
}) => (
  <section aria-label="Local audit timeline" className="stack">
    <div className="status-row">
      <h4>Local Audit Timeline</h4>
      <span className="status-badge">{model.entries.length} events</span>
    </div>
    <LocalAuditTimelineItemsList
      entries={model.entries}
      onCopyDiagnostics={onCopyDiagnostics}
    />
  </section>
);

const LocalSyncQueueItemsList = ({
  entries,
  onCopyDiagnostics,
  onDiscard,
  onRetry,
  pendingEntryIds
}: {
  readonly entries: readonly TaskQueuedWriteReadModelDto[];
  readonly onCopyDiagnostics: (safeDiagnostic: string) => void;
  readonly onDiscard: (entryId: string) => void;
  readonly onRetry: (entryId: string) => void;
  readonly pendingEntryIds: ReadonlySet<string>;
}) => {
  const itemContext = { onCopyDiagnostics, onDiscard, onRetry, pendingEntryIds };

  return (
    <VirtualList
      estimateSize={() => 112}
      getKey={(entry) => entry.id}
      itemComponent={LocalSyncQueueListItem}
      itemContext={itemContext}
      items={entries}
    />
  );
};

interface LocalSyncQueueListItemContext {
  readonly onCopyDiagnostics: (safeDiagnostic: string) => void;
  readonly onDiscard: (entryId: string) => void;
  readonly onRetry: (entryId: string) => void;
  readonly pendingEntryIds: ReadonlySet<string>;
}

const LocalSyncQueueListItem = ({
  context,
  item
}: VirtualListItemProps<TaskQueuedWriteReadModelDto, LocalSyncQueueListItemContext>) => (
  <LocalSyncQueueItem
    entry={item}
    onCopyDiagnostics={context.onCopyDiagnostics}
    onDiscard={context.onDiscard}
    onRetry={context.onRetry}
    pendingEntryIds={context.pendingEntryIds}
  />
);

const LocalAuditTimelineItemsList = ({
  entries,
  onCopyDiagnostics
}: {
  readonly entries: readonly TaskLocalAuditTimelineEntryDto[];
  readonly onCopyDiagnostics: (safeDiagnostic: string) => void;
}) => {
  const itemContext = { onCopyDiagnostics };

  return (
    <VirtualList
      estimateSize={() => 92}
      getKey={(entry) => `${entry.correlationId}:${entry.occurredAt}`}
      itemComponent={LocalAuditTimelineListItem}
      itemContext={itemContext}
      items={entries}
    />
  );
};

interface LocalAuditTimelineListItemContext {
  readonly onCopyDiagnostics: (safeDiagnostic: string) => void;
}

const LocalAuditTimelineListItem = ({
  context,
  item
}: VirtualListItemProps<
  TaskLocalAuditTimelineEntryDto,
  LocalAuditTimelineListItemContext
>) => (
  <LocalAuditTimelineItem entry={item} onCopyDiagnostics={context.onCopyDiagnostics} />
);

const LocalAuditTimelineItem = ({
  entry,
  onCopyDiagnostics
}: {
  readonly entry: TaskLocalAuditTimelineEntryDto;
  readonly onCopyDiagnostics: (safeDiagnostic: string) => void;
}) => (
  <div className="stack">
    <div className="status-row">
      <strong>{entry.kindLabel}</strong>
      <span className={`status-badge notice-${entry.tone}`}>{entry.occurredAt}</span>
      {entry.itemId ? <span className="status-badge">{entry.itemId}</span> : null}
      {entry.nodeId ? <span className="status-badge">{entry.nodeId}</span> : null}
    </div>
    <p>{entry.summary}</p>
    <div className="toolbar">
      <button
        aria-label={`Copy audit diagnostics ${entry.correlationId}`}
        className="button-secondary"
        onClick={() => onCopyDiagnostics(entry.safeDiagnostic)}
        title="Copy audit diagnostics"
        type="button"
      >
        <Clipboard size={16} />
        Copy
      </button>
    </div>
  </div>
);

const SprintCoverageMeter = ({ coverage }: { readonly coverage: TaskSprintCoverageDto }) => (
  <div className="meter-block">
    <div className="status-row">
      <strong>{coverage.sprintName}</strong>
      <span>{coverage.coveragePercent}% linked</span>
    </div>
    <progress
      aria-label={`Sprint coverage ${coverage.sprintName}`}
      aria-valuemax={100}
      aria-valuemin={0}
      aria-valuenow={coverage.coveragePercent}
      aria-valuetext={`${coverage.linkedItems} linked, ${coverage.unlinkedItems} unlinked`}
      className="meter"
      max={100}
      value={coverage.coveragePercent}
    />
    <p className="muted">
      {coverage.linkedItems} linked, {coverage.unlinkedItems} unlinked
    </p>
    {coverage.freshness?.isStale || coverage.freshness?.providerUnreachable ? (
      <p className="notice notice-warning" role="status">
        {coverage.freshness.message} Open plugin to sync when provider access is restored.
      </p>
    ) : null}
  </div>
);

const CommentComposer = ({
  comment,
  isInputDisabled,
  isSubmitDisabled,
  onChange,
  onSubmit
}: {
  readonly comment: string;
  readonly isInputDisabled: boolean;
  readonly isSubmitDisabled: boolean;
  readonly onChange: (value: string) => void;
  readonly onSubmit: () => void;
}) => (
  <div className="field-grid">
    <label>
      Comment
      <input
        disabled={isInputDisabled}
        placeholder="Example: Padding is off."
        value={comment}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
    <button type="button" onClick={onSubmit} disabled={isSubmitDisabled}>
      <MessageSquare size={16} />
      Comment
    </button>
  </div>
);

const BranchLinker = ({
  branchName,
  isInputDisabled,
  isSubmitDisabled,
  onChange,
  onSubmit
}: {
  readonly branchName: string;
  readonly isInputDisabled: boolean;
  readonly isSubmitDisabled: boolean;
  readonly onChange: (value: string) => void;
  readonly onSubmit: () => void;
}) => (
  <div className="field-grid">
    <label>
      Branch
      <input
        disabled={isInputDisabled}
        placeholder="Example: feature/checkout-form"
        value={branchName}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
    <button type="button" onClick={onSubmit} disabled={isSubmitDisabled}>
      <GitBranch size={16} />
      Branch
    </button>
  </div>
);

const CommitFeed = ({ feed }: { readonly feed: TaskDevelopmentFeedDto }) => (
  <section>
    <h4>Commit Message Feed</h4>
    {feed.commits.length > 0 ? (
      <VirtualList
        ariaLabel="Commit messages"
        estimateSize={() => 32}
        getKey={(commit) => commit.sha}
        itemComponent={CommitFeedListItem}
        items={feed.commits}
      />
    ) : (
      <ul className="dense-list">
        <li>No commits available from this provider.</li>
      </ul>
    )}
  </section>
);

const CommitFeedListItem = ({
  item
}: VirtualListItemProps<TaskDevelopmentFeedDto["commits"][number], undefined>) => (
  <>{item.message}</>
);
