import type { WorkflowAction, WorkflowDefinition, WorkflowMap, WorkflowState } from "./WorkflowMap";

export type WorkflowAuditSeverity = "error" | "warning";

export interface WorkflowAuditFinding {
  readonly actionId?: string;
  readonly message: string;
  readonly ruleId: string;
  readonly severity: WorkflowAuditSeverity;
  readonly workflowId: string;
}

export const auditWorkflowMap = (map: WorkflowMap): readonly WorkflowAuditFinding[] => {
  const workflowIds = new Set(map.workflows.map((workflow) => workflow.id));

  return [
    ...duplicateWorkflowFindings(map.workflows),
    ...map.workflows.flatMap((workflow) => [
      ...workflowShapeFindings(workflow),
      ...actionFindings(workflow),
      ...transitionFindings(workflow, workflowIds),
      ...stateRecoveryFindings(workflow)
    ])
  ];
};

const duplicateWorkflowFindings = (
  workflows: readonly WorkflowDefinition[]
): readonly WorkflowAuditFinding[] => {
  const seen = new Set<string>();
  const duplicates = new Set<string>();

  workflows.forEach((workflow) => {
    if (seen.has(workflow.id)) {
      duplicates.add(workflow.id);
      return;
    }
    seen.add(workflow.id);
  });

  return Array.from(duplicates).map((workflowId) => ({
    ruleId: "workflow.unique-id",
    severity: "error" as const,
    workflowId,
    message: `Workflow ${workflowId} is declared more than once.`
  }));
};

const workflowShapeFindings = (workflow: WorkflowDefinition): readonly WorkflowAuditFinding[] => {
  const findings: WorkflowAuditFinding[] = [];

  if (!workflow.primaryGoal.trim()) {
    findings.push(finding(workflow, "workflow.primary-goal", "Workflow needs a primary goal."));
  }
  if (!workflow.userActions.some((action) => action.isPrimary)) {
    findings.push(finding(workflow, "workflow.primary-action", "Workflow needs a primary user action."));
  }
  if (workflow.entryConditions.length === 0) {
    findings.push(finding(workflow, "workflow.entry-condition", "Workflow needs an entry condition."));
  }
  if (workflow.exitTransitions.length === 0) {
    findings.push(finding(workflow, "workflow.dead-end", "Workflow needs at least one exit transition."));
  }
  if (workflow.testEvidence.length === 0) {
    findings.push(finding(workflow, "workflow.test-evidence", "Workflow needs test evidence."));
  }

  return findings;
};

const actionFindings = (workflow: WorkflowDefinition): readonly WorkflowAuditFinding[] => {
  const actionIds = new Set<string>();
  const duplicateActionFindings: WorkflowAuditFinding[] = [];
  const allActions = [...workflow.userActions, ...workflow.systemActions];

  allActions.forEach((action) => {
    if (actionIds.has(action.id)) {
      duplicateActionFindings.push(
        finding(workflow, "workflow.unique-action-id", `Action ${action.id} is duplicated.`, action)
      );
    }
    actionIds.add(action.id);
  });

  return [
    ...duplicateActionFindings,
    ...allActions.flatMap((action) => [
      ...providerActionFindings(workflow, action),
      ...writeActionFindings(workflow, action),
      ...backendActionFindings(workflow, action)
    ])
  ];
};

const providerActionFindings = (
  workflow: WorkflowDefinition,
  action: WorkflowAction
): readonly WorkflowAuditFinding[] => {
  if (!action.requiresProvider) {
    return [];
  }

  if ((action.requiredCapabilities ?? []).length > 0) {
    return [];
  }

  return [
    finding(
      workflow,
      "workflow.provider-action-declares-capability",
      `Provider action ${action.id} must declare required capabilities.`,
      action
    )
  ];
};

const writeActionFindings = (
  workflow: WorkflowDefinition,
  action: WorkflowAction
): readonly WorkflowAuditFinding[] => {
  if (!isWriteLikeAction(action)) {
    return [];
  }

  const feedback = action.feedback;
  const hasFeedback =
    Boolean(feedback?.pending.trim()) &&
    Boolean(feedback?.success.trim()) &&
    Boolean(feedback?.failure.trim());
  const hasRecovery = (action.recoveryActions ?? []).length > 0;

  if (hasFeedback && hasRecovery) {
    return [];
  }

  return [
    finding(
      workflow,
      "workflow.write-action-feedback",
      `Write action ${action.id} must model pending, success, failure, and recovery states.`,
      action
    )
  ];
};

const backendActionFindings = (
  workflow: WorkflowDefinition,
  action: WorkflowAction
): readonly WorkflowAuditFinding[] => {
  if (!action.requiresBackend || action.backendAssisted) {
    return [];
  }

  return [
    finding(
      workflow,
      "workflow.backend-action-marked",
      `Backend-required action ${action.id} must be marked backend-assisted.`,
      action
    )
  ];
};

const transitionFindings = (
  workflow: WorkflowDefinition,
  workflowIds: ReadonlySet<string>
): readonly WorkflowAuditFinding[] =>
  workflow.exitTransitions
    .filter((transition) => transition.target !== "sync-center" && !workflowIds.has(transition.target))
    .map((transition) =>
      finding(
        workflow,
        "workflow.exit-target-exists",
        `Exit transition ${transition.label} points to missing target ${transition.target}.`
      )
    );

const stateRecoveryFindings = (workflow: WorkflowDefinition): readonly WorkflowAuditFinding[] =>
  workflow.errorStates
    .filter((state) => !hasRecovery(state))
    .map((state) =>
      finding(
        workflow,
        "workflow.error-state-recovery",
        `Error state ${state.id} needs at least one recovery action.`
      )
    );

const isWriteLikeAction = (action: WorkflowAction): boolean =>
  action.kind === "provider-write" || action.kind === "local-write" || action.kind === "sync";

const hasRecovery = (state: WorkflowState): boolean => (state.recoveryActions ?? []).length > 0;

const finding = (
  workflow: WorkflowDefinition,
  ruleId: string,
  message: string,
  action?: WorkflowAction
): WorkflowAuditFinding => ({
  actionId: action?.id,
  message,
  ruleId,
  severity: "error",
  workflowId: workflow.id
});
