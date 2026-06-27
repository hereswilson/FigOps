import {
  workflowMap,
  workflowPanelLabelsFromMap,
  workflowStepsFromMap,
  type WorkflowId,
  type WorkflowStep
} from "./workflows/WorkflowMap";

export type { WorkflowId, WorkflowStep };

export const workflowPanelLabels = workflowPanelLabelsFromMap(workflowMap);

export const workflowSteps: readonly WorkflowStep[] = workflowStepsFromMap(workflowMap);

export const getNextWorkflowStepIndex = (currentIndex: number, key: string) => {
  if (key === "ArrowRight") {
    return (currentIndex + 1) % workflowSteps.length;
  }

  if (key === "ArrowLeft") {
    return (currentIndex - 1 + workflowSteps.length) % workflowSteps.length;
  }

  if (key === "Home") {
    return 0;
  }

  if (key === "End") {
    return workflowSteps.length - 1;
  }

  return currentIndex;
};
