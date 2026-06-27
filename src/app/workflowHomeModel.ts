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

export interface WorkflowHomeModel {
  readonly activationPath: readonly WorkflowHomeActivationStep[];
  readonly queuedCount: number;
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
