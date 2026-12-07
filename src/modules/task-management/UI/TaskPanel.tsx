import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useReducer, useState } from "react";
import type { PluginBridgeClient } from "@core/plugin-bridge/PluginBridge";
import { AppError } from "@core/errors/AppError";
import { figOpsQueryKeys } from "@core/ui/queryKeys";
import type {
  TaskLocalAuditTimelineDto,
  TaskOutboxReadModelDto,
  TaskSprintCoverageDto
} from "../PublicAPI/contracts";
import {
  AddCommentCommand,
  DiscardQueuedWriteCommand,
  LinkBranchCommand,
  LinkSelectionToTaskCommand,
  PushDesignSpecCommand,
  PushHandoffStatusCommand,
  ReplayQueuedWriteCommand,
  SyncCanvasStatusCommand
} from "../PublicAPI/messages";
import { TaskPanelView } from "./TaskPanelView";
import type { HandoffLifecycleOption, TaskPanelController } from "./TaskPanelTypes";
import { handoffLifecycleLabels } from "./TaskPanelTypes";
import {
  localAuditTimelineQueryOptions,
  sprintCoverageQueryOptions,
  taskOutboxQueryOptions,
  taskPanelQueryOptions
} from "./taskQueryOptions";

interface TaskPanelProps {
  readonly bridge: PluginBridgeClient;
  readonly initialItemId?: string;
  readonly onActiveItemIdChange?: (itemId: string) => void;
}

interface TaskPanelState {
  readonly itemId: string;
  readonly activeItemId: string | null;
  readonly sprintName: string;
  readonly activeSprintName: string | null;
  readonly comment: string;
  readonly branchName: string;
  readonly lifecycleState: HandoffLifecycleOption;
  readonly message: string;
}

type TaskPanelAction = {
  readonly type: "patch";
  readonly patch: Partial<TaskPanelState>;
};

const initialTaskPanelState: TaskPanelState = {
  itemId: "",
  activeItemId: null,
  sprintName: "",
  activeSprintName: null,
  comment: "",
  branchName: "",
  lifecycleState: "ready",
  message: ""
};

const emptyOutboxReadModel: TaskOutboxReadModelDto = {
  entries: [],
  hasQueuedWrites: false,
  openPluginToSyncMessage:
    "Open this Figma file and run the plugin to retry pending sync items."
};

const emptyAuditTimelineReadModel: TaskLocalAuditTimelineDto = {
  fileKey: "current-file",
  entries: [],
  hasEntries: false
};

const taskPanelReducer = (
  state: TaskPanelState,
  action: TaskPanelAction
): TaskPanelState => {
  switch (action.type) {
    case "patch":
      return { ...state, ...action.patch };
  }
};

export const TaskPanel = ({ bridge, initialItemId, onActiveItemIdChange }: TaskPanelProps) => {
  const controller = useTaskPanelController(bridge, initialItemId, onActiveItemIdChange);

  return <TaskPanelView controller={controller} />;
};

const useSprintCoverage = (
  bridge: PluginBridgeClient,
  sprintName: string | null
): TaskSprintCoverageDto | null => {
  const query = useQuery(sprintCoverageQueryOptions(bridge, sprintName));

  return query.data ?? null;
};

const useTaskPanelController = (
  bridge: PluginBridgeClient,
  initialItemId: string | undefined,
  onActiveItemIdChange: ((itemId: string) => void) | undefined
): TaskPanelController => {
  const queryClient = useQueryClient();
  const [state, dispatch] = useReducer(taskPanelReducer, initialTaskPanelState);
  const [pendingQueueEntryIds, setPendingQueueEntryIds] = useState<ReadonlySet<string>>(
    () => new Set()
  );
  const {
    activeItemId,
    activeSprintName,
    branchName,
    comment,
    itemId,
    lifecycleState,
    message,
    sprintName
  } = state;
  const patchState = (patch: Partial<TaskPanelState>) => dispatch({ type: "patch", patch });

  useEffect(() => {
    const normalized = initialItemId?.trim();
    if (!normalized) {
      return;
    }

    dispatch({ type: "patch", patch: { itemId: normalized, activeItemId: normalized } });
    onActiveItemIdChange?.(normalized);
  }, [initialItemId, onActiveItemIdChange]);

  const taskPanelQuery = useQuery(taskPanelQueryOptions(bridge, activeItemId));
  const taskPanelReadModel = taskPanelQuery.data ?? null;
  const item = taskPanelReadModel?.item ?? null;
  const feed = taskPanelReadModel?.developmentFeed ?? null;
  const freshnessBadges = taskPanelReadModel?.freshnessBadges ?? [];
  const outboxReadModel = useQuery(taskOutboxQueryOptions(bridge)).data ?? emptyOutboxReadModel;
  const auditTimeline =
    useQuery(localAuditTimelineQueryOptions(bridge)).data ?? emptyAuditTimelineReadModel;
  const coverage = useSprintCoverage(bridge, activeSprintName);
  const trimmedItemId = itemId.trim();
  const trimmedSprintName = sprintName.trim();
  const trimmedComment = comment.trim();
  const trimmedBranchName = branchName.trim();
  const hasItemId = trimmedItemId.length > 0;
  const hasSprintName = trimmedSprintName.length > 0;
  const hasComment = trimmedComment.length > 0;
  const hasBranchName = trimmedBranchName.length > 0;
  const activeTaskWriteId = item?.id ?? activeItemId ?? trimmedItemId;
  const hasActiveTaskWriteId = activeTaskWriteId.trim().length > 0;

  const invalidateTrackedItem = (id: string) => {
    void queryClient.invalidateQueries({ queryKey: figOpsQueryKeys.task.panel(id) });
  };
  const invalidateDevelopmentFeed = (id: string) => {
    void queryClient.invalidateQueries({ queryKey: figOpsQueryKeys.task.developmentFeed(id) });
  };
  const invalidateOutbox = () => {
    void queryClient.invalidateQueries({ queryKey: figOpsQueryKeys.task.outbox });
  };
  const invalidateAuditTimeline = () => {
    void queryClient.invalidateQueries({
      queryKey: figOpsQueryKeys.task.auditTimeline("current-file")
    });
  };

  const linkSelectionMutation = useMutation({
    mutationFn: (id: string) => bridge.send(new LinkSelectionToTaskCommand(id)),
    onSuccess: (_result, id) => {
      patchState({ message: "Selection linked to tracked item." });
      void queryClient.invalidateQueries({ queryKey: figOpsQueryKeys.task.trackedItem(id) });
      void queryClient.invalidateQueries({ queryKey: figOpsQueryKeys.task.panel(id) });
      invalidateAuditTimeline();
    }
  });
  const addCommentMutation = useMutation({
    mutationFn: (request: { readonly id: string; readonly markdownMessage: string }) =>
      bridge.send(new AddCommentCommand(request.id, request.markdownMessage)),
    onSuccess: (result, request) => {
      patchState({
        comment: "",
        message: result ? "Comment recorded." : "Comment queued locally."
      });
      void queryClient.invalidateQueries({
        queryKey: figOpsQueryKeys.task.trackedItem(request.id)
      });
      void queryClient.invalidateQueries({ queryKey: figOpsQueryKeys.task.panel(request.id) });
      if (!result) {
        invalidateOutbox();
      }
      invalidateAuditTimeline();
    }
  });
  const pushStatusMutation = useMutation({
    mutationFn: (id: string) => bridge.send(new PushHandoffStatusCommand(id, "Design handoff ready")),
    onSuccess: (result, id) => {
      patchState({ message: result ? "Handoff status pushed." : "Handoff status queued locally." });
      void queryClient.invalidateQueries({ queryKey: figOpsQueryKeys.task.trackedItem(id) });
      void queryClient.invalidateQueries({ queryKey: figOpsQueryKeys.task.panel(id) });
      if (!result) {
        invalidateOutbox();
      }
      invalidateAuditTimeline();
    }
  });
  const pushLifecycleMutation = useMutation({
    mutationFn: (request: {
      readonly id: string;
      readonly status: string;
    }) => bridge.send(new PushHandoffStatusCommand(request.id, request.status)),
    onSuccess: (result, request) => {
      patchState({
        message: result ? "Handoff status pushed." : "Handoff status queued locally."
      });
      void queryClient.invalidateQueries({
        queryKey: figOpsQueryKeys.task.trackedItem(request.id)
      });
      void queryClient.invalidateQueries({ queryKey: figOpsQueryKeys.task.panel(request.id) });
      if (!result) {
        invalidateOutbox();
      }
      invalidateAuditTimeline();
    }
  });
  const pushSpecMutation = useMutation({
    mutationFn: (id: string) => bridge.send(new PushDesignSpecCommand(id, "")),
    onSuccess: (result, id) => {
      patchState({ message: result ? "Design spec recorded." : "Design spec queued locally." });
      void queryClient.invalidateQueries({ queryKey: figOpsQueryKeys.task.trackedItem(id) });
      void queryClient.invalidateQueries({ queryKey: figOpsQueryKeys.task.panel(id) });
      if (!result) {
        invalidateOutbox();
      }
      invalidateAuditTimeline();
    },
    onError: (error) => {
      patchState({
        message: error instanceof AppError
          ? error.message
          : "Design spec could not be prepared. Select a frame or component and retry."
      });
    }
  });
  const syncCanvasMutation = useMutation({
    mutationFn: (id: string) => bridge.send(new SyncCanvasStatusCommand(id)),
    onSuccess: (_result, id) => {
      patchState({ message: "Canvas status synced." });
      void queryClient.invalidateQueries({ queryKey: figOpsQueryKeys.task.trackedItem(id) });
      void queryClient.invalidateQueries({ queryKey: figOpsQueryKeys.task.panel(id) });
      invalidateAuditTimeline();
    }
  });
  const linkBranchMutation = useMutation({
    mutationFn: (request: { readonly id: string; readonly branchName: string }) =>
      bridge.send(new LinkBranchCommand(request.id, request.branchName)),
    onSuccess: (_result, request) => {
      patchState({ message: "Branch linked." });
      void queryClient.invalidateQueries({
        queryKey: figOpsQueryKeys.task.developmentFeed(item?.id ?? request.id)
      });
      void queryClient.invalidateQueries({
        queryKey: figOpsQueryKeys.task.panel(item?.id ?? request.id)
      });
      invalidateAuditTimeline();
    }
  });
  const replayQueuedWriteMutation = useMutation({
    mutationFn: (entryId: string) => bridge.send(new ReplayQueuedWriteCommand(entryId)),
    onSuccess: (entry) => {
      patchState({
        message:
          entry.status === "succeeded"
            ? "Pending Sync item synced."
            : "Pending Sync item still needs attention."
      });
      invalidateOutbox();
      if (activeItemId) {
        void queryClient.invalidateQueries({ queryKey: figOpsQueryKeys.task.panel(activeItemId) });
      }
      invalidateAuditTimeline();
    },
    onSettled: (_entry, _error, entryId) => {
      unmarkPendingQueueEntry(entryId);
    }
  });
  const discardQueuedWriteMutation = useMutation({
    mutationFn: (entryId: string) => bridge.send(new DiscardQueuedWriteCommand(entryId)),
    onSuccess: () => {
      patchState({ message: "Pending Sync item discarded." });
      void queryClient.invalidateQueries({ queryKey: figOpsQueryKeys.task.outbox });
      void queryClient.invalidateQueries({
        queryKey: figOpsQueryKeys.task.auditTimeline("current-file")
      });
    },
    onSettled: (_entry, _error, entryId) => {
      unmarkPendingQueueEntry(entryId);
    }
  });
  const copySafeDiagnostics = (safeDiagnostic: string, copiedMessage = "Safe diagnostics copied.") => {
    if (!navigator.clipboard) {
      patchState({ message: "Clipboard unavailable." });
      return;
    }

    void navigator.clipboard
      .writeText(safeDiagnostic)
      .then(() => patchState({ message: copiedMessage }))
      .catch(() => patchState({ message: "Safe diagnostics could not be copied." }));
  };

  const fetchItem = () => {
    const nextItemId = trimmedItemId;
    if (activeItemId === nextItemId) {
      invalidateTrackedItem(nextItemId);
      invalidateDevelopmentFeed(item?.id ?? nextItemId);
    }
    patchState({ activeItemId: nextItemId });
    onActiveItemIdChange?.(nextItemId);
  };

  const markPendingQueueEntry = (entryId: string): boolean => {
    if (pendingQueueEntryIds.has(entryId)) {
      return false;
    }

    setPendingQueueEntryIds((current) => new Set(current).add(entryId));
    return true;
  };

  const unmarkPendingQueueEntry = (entryId: string | undefined) => {
    if (!entryId) {
      return;
    }

    setPendingQueueEntryIds((current) => {
      const next = new Set(current);
      next.delete(entryId);
      return next;
    });
  };

  const retryQueuedWrite = (entryId: string) => {
    if (markPendingQueueEntry(entryId)) {
      replayQueuedWriteMutation.mutate(entryId);
    }
  };

  const discardQueuedWrite = (entryId: string) => {
    if (markPendingQueueEntry(entryId)) {
      discardQueuedWriteMutation.mutate(entryId);
    }
  };

  const loadCoverage = () => {
    const nextSprintName = trimmedSprintName;
    if (activeSprintName === nextSprintName) {
      void queryClient.invalidateQueries({
        queryKey: figOpsQueryKeys.task.sprintCoverage(nextSprintName)
      });
    }
    patchState({ activeSprintName: nextSprintName });
  };

  return {
    auditTimeline,
    branchName,
    comment,
    coverage,
    disabledActions: {
      loadCoverage: !hasSprintName,
      pushSpec: pushSpecMutation.isPending || !hasActiveTaskWriteId,
      pushStatus: pushStatusMutation.isPending || !hasActiveTaskWriteId,
      syncCanvas: syncCanvasMutation.isPending || !hasActiveTaskWriteId
    },
    feed,
    freshnessBadges,
    isBranchInputDisabled: linkBranchMutation.isPending,
    isBranchSubmitDisabled:
      linkBranchMutation.isPending || !hasActiveTaskWriteId || !hasBranchName,
    isCommentInputDisabled: addCommentMutation.isPending,
    isCommentSubmitDisabled:
      addCommentMutation.isPending || !hasActiveTaskWriteId || !hasComment,
    isFetchDisabled: taskPanelQuery.isFetching || !hasItemId,
    isLifecycleStateDisabled: pushLifecycleMutation.isPending,
    isLifecyclePushDisabled: pushLifecycleMutation.isPending || !hasActiveTaskWriteId,
    isLinkDisabled: linkSelectionMutation.isPending || !hasItemId,
    item,
    itemId,
    lifecycleState,
    message,
    onBranchChange: (value) => patchState({ branchName: value }),
    onCommentChange: (value) => patchState({ comment: value }),
    onCopyAuditDiagnostics: (safeDiagnostic) =>
      copySafeDiagnostics(safeDiagnostic, "Audit diagnostics copied."),
    onCopyQueuedDiagnostics: copySafeDiagnostics,
    onDiscardQueuedWrite: discardQueuedWrite,
    onFetch: fetchItem,
    onItemIdChange: (value) => patchState({ itemId: value }),
    onLifecycleStateChange: (value) => patchState({ lifecycleState: value }),
    onLinkSelection: () => linkSelectionMutation.mutate(trimmedItemId),
    onLoadCoverage: loadCoverage,
    onPushLifecycle: () =>
      pushLifecycleMutation.mutate({
        id: activeTaskWriteId,
        status: handoffLifecycleLabels[lifecycleState]
      }),
    onPushSpec: () => pushSpecMutation.mutate(activeTaskWriteId),
    onPushStatus: () => pushStatusMutation.mutate(activeTaskWriteId),
    onRetryQueuedWrite: retryQueuedWrite,
    onSprintNameChange: (value) => patchState({ sprintName: value }),
    onSubmitBranch: () =>
      linkBranchMutation.mutate({ id: activeTaskWriteId, branchName: trimmedBranchName }),
    onSubmitComment: () =>
      addCommentMutation.mutate({ id: activeTaskWriteId, markdownMessage: trimmedComment }),
    onSyncCanvas: () => syncCanvasMutation.mutate(activeTaskWriteId),
    outboxReadModel,
    pendingQueueEntryIds,
    sprintName
  };
};
