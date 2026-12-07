import type { SelectionSnapshot, SelectionNodeSnapshot } from "@core/figma/SelectionSnapshot";
import type {
  TaskItemDto,
  TaskOutboxReadModelDto
} from "@modules/task-management/PublicAPI";
import {
  productActivationPath,
  type ProductActivationMilestoneId
} from "./workflows/WorkflowMap";

export type WorkflowHomeActionTarget = "code" | "settings" | "sync" | "tasks";
export type WorkflowHomeActivationStatus = "available" | "current" | "later";
export type WorkflowHomeReadinessStatus =
  | "available"
  | "clear"
  | "needs-attention"
  | "ready"
  | "waiting";

interface WorkflowHomeAction {
  readonly description: string;
  readonly label: string;
  readonly opensSync: boolean;
  readonly target: WorkflowHomeActionTarget;
}

export interface WorkflowHomeActivationStep {
  readonly evidenceRequired: readonly string[];
  readonly id: ProductActivationMilestoneId;
  readonly label: string;
  readonly releaseRule: string;
  readonly status: WorkflowHomeActivationStatus;
  readonly statusLabel: string;
  readonly valueSignal: string;
  readonly workflowId: string;
}

export interface WorkflowHomePackagePreview {
  readonly statusLabel: string;
  readonly summary: string;
  readonly title: "Handoff Package";
}

export interface WorkflowHomeStatusItem {
  readonly detail: string;
  readonly id: string;
  readonly label: string;
  readonly status: WorkflowHomeReadinessStatus;
  readonly statusLabel: string;
}

export interface WorkflowHomeModel {
  readonly activationPath: readonly WorkflowHomeActivationStep[];
  readonly packageItems: readonly WorkflowHomeStatusItem[];
  readonly packagePreview: WorkflowHomePackagePreview;
  readonly queuedCount: number;
  readonly readinessItems: readonly WorkflowHomeStatusItem[];
  readonly selectedNodeId: string | null;
  readonly selectedNodeName: string;
  readonly selectionStatus: string;
  readonly selectionSummary: string;
  readonly syncLabel: string;
  readonly taskLinkDetail: string;
  readonly taskLinkLabel: string;
  readonly nextAction: WorkflowHomeAction;
}

export interface WorkflowHomeModelInput {
  readonly linkedTask?: TaskItemDto | null;
  readonly outbox?: TaskOutboxReadModelDto | null;
  readonly selection?: SelectionSnapshot | null;
}

export const buildWorkflowHomeModel = ({
  linkedTask,
  outbox,
  selection
}: WorkflowHomeModelInput): WorkflowHomeModel => {
  const selectedNodeId = selectedNodeIdFrom(selection);
  const selectionNodes = Array.isArray(selection?.nodes) ? selection.nodes : [];
  const selectedNode = selectedNodeId ? findSelectedNode(selectionNodes, selectedNodeId) : null;
  const selectedNodeName = selectedNode
    ? compactText(selectedNode.name, "Selected frame")
    : "No frame selected";
  const selectionSummary = selectedNode
    ? `${compactText(selectedNode.type, "Node").toUpperCase()} selected`
    : "Select a frame to start.";
  const selectionStatus = selectedNode ? `${titleCase(selectedNode.type)} selected` : "No selection";
  const queuedCount = outbox?.entries.length ?? 0;
  const linkedTaskKey = linkedTask ? compactText(linkedTask.key || linkedTask.id, "Linked task") : null;

  return {
    queuedCount,
    packageItems: packageItemsFor({
      linkedTask,
      linkedTaskKey,
      queuedCount,
      selectedNode,
      selectedNodeName
    }),
    packagePreview: packagePreviewFor({ linkedTask, queuedCount, selectedNode }),
    readinessItems: readinessItemsFor({
      linkedTask,
      linkedTaskKey,
      queuedCount,
      selectedNode,
      selectedNodeName
    }),
    selectedNodeId,
    selectedNodeName,
    selectionStatus,
    selectionSummary,
    syncLabel: queuedCount > 0 ? `${queuedCount} pending` : "Clear",
    taskLinkLabel: taskLinkLabel({ linkedTaskKey, selectedNode }),
    taskLinkDetail: taskLinkDetail({ linkedTask, selectedNode }),
    activationPath: activationPathFor({ linkedTask, queuedCount, selectedNode }),
    nextAction: nextActionFor({ linkedTask, queuedCount, selectedNode, selectedNodeName })
  };
};

const packagePreviewFor = ({
  linkedTask,
  queuedCount,
  selectedNode
}: {
  readonly linkedTask?: TaskItemDto | null;
  readonly queuedCount: number;
  readonly selectedNode: SelectionNodeSnapshot | null;
}): WorkflowHomePackagePreview => {
  if (queuedCount > 0) {
    return {
      title: "Handoff Package",
      statusLabel: "Needs sync review",
      summary: "Review pending updates before sending package changes to providers."
    };
  }

  if (linkedTask) {
    return {
      title: "Handoff Package",
      statusLabel: "Ready to prepare",
      summary:
        "Prepare the selected frame into a reviewable package with task context, code, tokens, sync, and QA evidence."
    };
  }

  if (selectedNode) {
    return {
      title: "Handoff Package",
      statusLabel: "Needs task link",
      summary: "Link the selected frame to make the package useful for developers and PMs."
    };
  }

  return {
    title: "Handoff Package",
    statusLabel: "Needs selection",
    summary: "Select a frame to create the first reviewable handoff package."
  };
};

const packageItemsFor = ({
  linkedTask,
  linkedTaskKey,
  queuedCount,
  selectedNode,
  selectedNodeName
}: {
  readonly linkedTask?: TaskItemDto | null;
  readonly linkedTaskKey: string | null;
  readonly queuedCount: number;
  readonly selectedNode: SelectionNodeSnapshot | null;
  readonly selectedNodeName: string;
}): readonly WorkflowHomeStatusItem[] => [
  {
    id: "selection-snapshot",
    label: "Selection snapshot",
    ...statusDetail(
      selectedNode ? "ready" : "needs-attention",
      selectedNode ? `${selectedNodeName} is ready.` : "Select a frame."
    )
  },
  {
    id: "linked-task-context",
    label: "Linked task context",
    ...statusDetail(
      taskLinkReadinessStatus({ linkedTask, selectedNode }),
      linkedTaskContextDetail({ linkedTask, linkedTaskKey, selectedNode })
    )
  },
  {
    id: "code-and-tokens",
    label: "Code and tokens",
    ...statusDetail(
      linkedTask ? "available" : "waiting",
      linkedTask
        ? "Prepare handoff to generate snippets and token specs."
        : "Generate after the package is prepared."
    )
  },
  {
    id: "pending-sync",
    label: "Pending Sync",
    ...statusDetail(
      queuedCount > 0 ? "needs-attention" : "clear",
      queuedCount > 0 ? `${queuedCount} queued updates need review.` : "No queued updates."
    )
  },
  {
    id: "build-evidence",
    label: "Build evidence",
    ...statusDetail("waiting", "Record after generation.")
  }
];

const readinessItemsFor = ({
  linkedTask,
  linkedTaskKey,
  queuedCount,
  selectedNode,
  selectedNodeName
}: {
  readonly linkedTask?: TaskItemDto | null;
  readonly linkedTaskKey: string | null;
  readonly queuedCount: number;
  readonly selectedNode: SelectionNodeSnapshot | null;
  readonly selectedNodeName: string;
}): readonly WorkflowHomeStatusItem[] => [
  {
    id: "current-selection",
    label: "Current selection",
    ...statusDetail(
      selectedNode ? "ready" : "needs-attention",
      selectedNode
        ? `${selectedNodeName} is selected.`
        : "Select a frame to start the handoff package."
    )
  },
  {
    id: "provider-access",
    label: "Provider access",
    ...statusDetail(
      linkedTask ? "ready" : "available",
      linkedTask
        ? "Provider returned linked task context."
        : "Provider access can be checked before linking work."
    )
  },
  {
    id: "task-link",
    label: "Task link",
    ...statusDetail(
      taskLinkReadinessStatus({ linkedTask, selectedNode }),
      taskLinkReadinessDetail({ linkedTask, linkedTaskKey, selectedNode })
    )
  },
  {
    id: "handoff-package",
    label: "Handoff Package",
    ...statusDetail(
      linkedTask ? "available" : "waiting",
      linkedTask
        ? "Ready to generate from the current selection."
        : "Available after a frame and task are linked."
    )
  },
  {
    id: "pending-sync",
    label: "Pending Sync",
    ...statusDetail(
      queuedCount > 0 ? "needs-attention" : "clear",
      queuedCount > 0 ? `${queuedCount} queued updates need retry or discard.` : "No queued updates."
    )
  },
  {
    id: "build-evidence",
    label: "Build evidence",
    ...statusDetail("waiting", "Record in Verify after generation.")
  }
];

const linkedTaskContextDetail = ({
  linkedTask,
  linkedTaskKey,
  selectedNode
}: {
  readonly linkedTask?: TaskItemDto | null;
  readonly linkedTaskKey: string | null;
  readonly selectedNode: SelectionNodeSnapshot | null;
}): string => {
  if (linkedTask) {
    return `${compactText(linkedTaskKey ?? linkedTask.id, "Linked task")} is linked.`;
  }

  return selectedNode ? "No task linked." : "Link after selecting a frame.";
};

const taskLinkReadinessStatus = ({
  linkedTask,
  selectedNode
}: {
  readonly linkedTask?: TaskItemDto | null;
  readonly selectedNode: SelectionNodeSnapshot | null;
}): WorkflowHomeReadinessStatus => {
  if (linkedTask) {
    return "ready";
  }

  return selectedNode ? "needs-attention" : "waiting";
};

const taskLinkReadinessDetail = ({
  linkedTask,
  linkedTaskKey,
  selectedNode
}: {
  readonly linkedTask?: TaskItemDto | null;
  readonly linkedTaskKey: string | null;
  readonly selectedNode: SelectionNodeSnapshot | null;
}): string => {
  if (linkedTask) {
    return `${compactText(linkedTaskKey ?? linkedTask.id, "Linked task")} is linked to ${compactText(
      linkedTask.title,
      "Linked task"
    )}.`;
  }

  return selectedNode
    ? "Link the selected frame to a real work item."
    : "Link after selecting a frame.";
};

const statusDetail = (
  status: WorkflowHomeReadinessStatus,
  detail: string
): Pick<WorkflowHomeStatusItem, "detail" | "status" | "statusLabel"> => ({
  detail,
  status,
  statusLabel: readinessStatusLabel(status)
});

const readinessStatusLabel = (status: WorkflowHomeReadinessStatus): string => {
  if (status === "needs-attention") {
    return "Needs attention";
  }

  if (status === "ready") {
    return "Ready";
  }

  if (status === "available") {
    return "Available";
  }

  return status === "clear" ? "Clear" : "Waiting";
};

export const selectedNodeIdFrom = (selection: SelectionSnapshot | null | undefined): string | null =>
  Array.isArray(selection?.selectedNodeIds)
    ? selection.selectedNodeIds.find(
        (id): id is string => typeof id === "string" && id.trim().length > 0
      ) ?? null
    : null;

const findSelectedNode = (
  nodes: readonly SelectionNodeSnapshot[],
  selectedNodeId: string
): SelectionNodeSnapshot | null => {
  for (const node of nodes) {
    if (node.id === selectedNodeId) {
      return node;
    }

    const childMatch = findSelectedNode(node.children ?? [], selectedNodeId);
    if (childMatch) {
      return childMatch;
    }
  }

  return null;
};

const taskLinkLabel = ({
  linkedTaskKey,
  selectedNode
}: {
  readonly linkedTaskKey: string | null;
  readonly selectedNode: SelectionNodeSnapshot | null;
}): string => {
  if (linkedTaskKey) {
    return linkedTaskKey;
  }

  return selectedNode ? "Not linked" : "No selected frame";
};

const taskLinkDetail = ({
  linkedTask,
  selectedNode
}: {
  readonly linkedTask?: TaskItemDto | null;
  readonly selectedNode: SelectionNodeSnapshot | null;
}): string => {
  if (linkedTask) {
    return `${compactText(linkedTask.title, "Linked task")} - ${compactText(
      linkedTask.state,
      "Unknown state"
    )}`;
  }

  return selectedNode ? "No task linked." : "Link after selecting a frame.";
};

const nextActionFor = ({
  linkedTask,
  queuedCount,
  selectedNode,
  selectedNodeName
}: {
  readonly linkedTask?: TaskItemDto | null;
  readonly queuedCount: number;
  readonly selectedNode: SelectionNodeSnapshot | null;
  readonly selectedNodeName: string;
}): WorkflowHomeAction => {
  if (queuedCount > 0) {
    return {
      description: "Review queued updates before sending anything.",
      label: "Sync pending work",
      opensSync: true,
      target: "sync"
    };
  }

  if (linkedTask) {
    return {
      description: "Check the selected frame before generating handoff output.",
      label: "Prepare handoff",
      opensSync: false,
      target: "code"
    };
  }

  if (selectedNode) {
    return {
      description: `Connect ${selectedNodeName} to the task it supports.`,
      label: "Link selected frame",
      opensSync: false,
      target: "tasks"
    };
  }

  return {
    description: "Connect your work tracker before linking frames to tasks.",
    label: "Connect providers",
    opensSync: false,
    target: "settings"
  };
};

const activationPathFor = ({
  linkedTask,
  queuedCount,
  selectedNode
}: {
  readonly linkedTask?: TaskItemDto | null;
  readonly queuedCount: number;
  readonly selectedNode: SelectionNodeSnapshot | null;
}): readonly WorkflowHomeActivationStep[] => {
  const currentMilestoneId = currentActivationMilestoneId({
    linkedTask,
    queuedCount,
    selectedNode
  });
  const currentIndex = productActivationPath.findIndex(
    (milestone) => milestone.id === currentMilestoneId
  );

  return productActivationPath.map((milestone, index) => {
    const status =
      index < currentIndex ? "available" : index === currentIndex ? "current" : "later";

    return {
      id: milestone.id,
      label: milestone.label,
      evidenceRequired: milestone.evidenceRequired,
      releaseRule: milestone.releaseRule,
      status,
      statusLabel: activationStatusLabel(status),
      valueSignal: milestone.valueSignal,
      workflowId: milestone.workflowId
    };
  });
};

const currentActivationMilestoneId = ({
  linkedTask,
  queuedCount,
  selectedNode
}: {
  readonly linkedTask?: TaskItemDto | null;
  readonly queuedCount: number;
  readonly selectedNode: SelectionNodeSnapshot | null;
}): ProductActivationMilestoneId => {
  if (queuedCount > 0) {
    return "review-pending-sync";
  }

  if (linkedTask) {
    return "generate-first-handoff-package";
  }

  if (selectedNode) {
    return "link-real-work-item";
  }

  return "connect-provider";
};

const activationStatusLabel = (status: WorkflowHomeActivationStatus): string => {
  if (status === "current") {
    return "Current";
  }

  return status === "available" ? "Available" : "Later";
};

const compactText = (value: string | undefined, fallback: string): string => {
  const normalized = value?.replace(/\s+/g, " ").trim();
  if (!normalized) {
    return fallback;
  }

  return normalized.length <= 80 ? normalized : `${normalized.slice(0, 77).trimEnd()}...`;
};

const titleCase = (value: string): string => {
  const normalized = compactText(value, "Node").toLowerCase();
  return `${normalized.slice(0, 1).toUpperCase()}${normalized.slice(1)}`;
};
