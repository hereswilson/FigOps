import type {
  WorkflowAction,
  WorkflowAuxiliarySurfaceDefinition,
  WorkflowDefinition,
  WorkflowMap,
  WorkflowScreenQuestions
} from "./WorkflowMap";

export type WorkflowAuditCriterionStatus = "fail" | "pass" | "warning";
export type WorkflowAuditCriterionSeverity = "error" | "warning";

export interface WorkflowRubricFinding {
  readonly actionId?: string;
  readonly message: string;
  readonly severity: WorkflowAuditCriterionSeverity;
  readonly workflowId: string;
}

export interface WorkflowAuditCriterionResult {
  readonly findings: readonly WorkflowRubricFinding[];
  readonly id: string;
  readonly maxScore: number;
  readonly score: number;
  readonly sourceRefs: readonly string[];
  readonly status: WorkflowAuditCriterionStatus;
  readonly summary: string;
}

export interface WorkflowManualReviewPrompt {
  readonly dimension: string;
  readonly prompt: string;
  readonly sourceRefs: readonly string[];
}

export interface WorkflowAuditScorecard {
  readonly criteria: readonly WorkflowAuditCriterionResult[];
  readonly manualReviewPrompts: readonly WorkflowManualReviewPrompt[];
  readonly overall: {
    readonly maxScore: number;
    readonly percent: number;
    readonly score: number;
  };
}

export interface WorkflowRubricCriterion {
  readonly evaluate: (map: WorkflowMap) => readonly WorkflowRubricFinding[];
  readonly id: string;
  readonly maxScore: number;
  readonly sourceRefs: readonly string[];
  readonly summary: string;
}

type WorkflowSurface = WorkflowDefinition | WorkflowAuxiliarySurfaceDefinition;

const screenQuestionFields: readonly [
  keyof WorkflowScreenQuestions,
  string
][] = [
  ["whereAmI", "Where am I?"],
  ["howDidIGetHere", "How did I get here?"],
  ["whatDoIClickNext", "What do I click next?"],
  ["whatDoesThisDo", "What does this do?"]
];

export const defaultWorkflowAuditRubric: readonly WorkflowRubricCriterion[] = [
  {
    id: "visibility-of-system-status",
    maxScore: 13,
    summary:
      "Async, provider, comparison, generation, visual review, and write actions need visible pending/success/failure feedback.",
    sourceRefs: [
      "NN/g usability heuristic: visibility of system status",
      "docs/designer-hci-knowledge-base.md#visibility-of-system-status"
    ],
    evaluate: (map) =>
      actionFindings(map, (workflow, action) => {
        if (!actionNeedsFeedback(action)) {
          return [];
        }

        return hasCompleteFeedback(action)
          ? []
          : [
              finding(
                workflow,
                "Action needs pending, success, and failure feedback.",
                action
              )
            ];
      })
  },
  {
    id: "recognition-over-recall",
    maxScore: 13,
    summary:
      "Each workflow needs visible entry context, a primary goal, a next action, and explicit exits so users do not memorize the flow.",
    sourceRefs: [
      "NN/g usability heuristic: recognition rather than recall",
      "docs/designer-hci-knowledge-base.md#recognition-over-recall"
    ],
    evaluate: (map) =>
      allSurfaces(map).flatMap((workflow) => {
        const findings: WorkflowRubricFinding[] = [];
        if (workflow.entryConditions.length === 0) {
          findings.push(finding(workflow, "Workflow needs entry context."));
        }
        if (!workflow.primaryGoal.trim()) {
          findings.push(finding(workflow, "Workflow needs a primary goal."));
        }
        if (!workflow.nextAction.label.trim()) {
          findings.push(finding(workflow, "Workflow needs a visible next action."));
        }
        if (workflow.exitTransitions.length === 0) {
          findings.push(finding(workflow, "Workflow needs at least one exit path."));
        }
        return findings;
      })
  },
  {
    id: "progressive-disclosure",
    maxScore: 12,
    summary:
      "A workflow should expose one primary action and keep the number of first-order user choices bounded.",
    sourceRefs: [
      "Hick/Hyman decision-time research",
      "Cognitive load theory",
      "docs/designer-hci-knowledge-base.md#progressive-disclosure"
    ],
    evaluate: (map) =>
      allSurfaces(map).flatMap((workflow) => {
        const primaryActions = workflow.userActions.filter((action) => action.isPrimary);
        const findings: WorkflowRubricFinding[] = [];

        if (primaryActions.length !== 1) {
          findings.push(
            finding(workflow, "Workflow should expose exactly one primary user action.")
          );
        }
        if (workflow.userActions.length > 5) {
          findings.push(
            finding(workflow, "Workflow exposes too many first-order user actions.")
          );
        }

        return findings;
      })
  },
  {
    id: "error-prevention-and-recovery",
    maxScore: 12,
    summary:
      "Write, destructive, and risky actions need recovery; destructive actions need confirmation.",
    sourceRefs: [
      "NN/g usability heuristic: error prevention",
      "FMEA risk review",
      "docs/designer-hci-knowledge-base.md#error-prevention-and-recovery"
    ],
    evaluate: (map) => [
      ...actionFindings(map, (workflow, action) => {
        const findings: WorkflowRubricFinding[] = [];

        if (isWriteLikeAction(action) && !hasRecoveryActions(action)) {
          findings.push(finding(workflow, "Write action needs recovery actions.", action));
        }
        if (isDestructiveAction(action) && !action.confirmation?.trim()) {
          findings.push(finding(workflow, "Destructive action needs confirmation.", action));
        }

        return findings;
      }),
      ...allSurfaces(map).flatMap((workflow) =>
        workflow.errorStates
          .filter((state) => (state.recoveryActions ?? []).length === 0)
          .map((state) =>
            finding(workflow, `Error state ${state.id} needs at least one recovery action.`)
          )
      )
    ]
  },
  {
    id: "provider-capability-clarity",
    maxScore: 13,
    summary:
      "Provider-dependent actions must declare the required capability so degraded states can be explained.",
    sourceRefs: [
      "Enterprise setup diagnostics",
      "docs/designer-hci-knowledge-base.md#forms-settings-and-diagnostics"
    ],
    evaluate: (map) =>
      actionFindings(map, (workflow, action) => {
        if (!action.requiresProvider || (action.requiredCapabilities ?? []).length > 0) {
          return [];
        }

        return [
          finding(
            workflow,
            "Provider-dependent action must declare required capabilities.",
            action
          )
        ];
      })
  },
  {
    id: "security-privacy-trust",
    maxScore: 13,
    summary:
      "Credential, diagnostics, URL, and provider-write workflows need safe diagnostics, validation, or explicit recovery.",
    sourceRefs: [
      "OWASP improper error handling",
      "NIST Privacy Framework",
      "docs/designer-hci-knowledge-base.md#trust-privacy-security-and-ethical-ux"
    ],
    evaluate: (map) =>
      actionFindings(map, (workflow, action) => {
        if (!isSecurityRelevantAction(action)) {
          return [];
        }

        const recoveryText = (action.recoveryActions ?? []).join(" ").toLowerCase();
        const feedbackText = [
          action.feedback?.pending,
          action.feedback?.success,
          action.feedback?.failure
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        const hasSafeDiagnosticOrValidation =
          recoveryText.includes("safe diagnostics") ||
          recoveryText.includes("diagnostics") ||
          recoveryText.includes("allowed origin") ||
          recoveryText.includes("manifest") ||
          feedbackText.includes("validat");

        return hasSafeDiagnosticOrValidation || hasRecoveryActions(action)
          ? []
          : [
              finding(
                workflow,
                "Security-relevant action needs validation, safe diagnostics, or explicit recovery.",
                action
              )
            ];
      })
  },
  {
    id: "backend-honesty",
    maxScore: 12,
    summary:
      "Actions that require backend infrastructure must be marked backend-assisted so plugin-only behavior is not overclaimed.",
    sourceRefs: [
      "Figma plugin runtime constraints",
      "docs/deep-native-without-backend.md",
      "docs/workflows/workflow-map.md#backend-assisted-boundaries"
    ],
    evaluate: (map) =>
      actionFindings(map, (workflow, action) =>
        action.requiresBackend && !action.backendAssisted
          ? [
              finding(
                workflow,
                "Backend-required action must be marked backend-assisted.",
                action
              )
            ]
          : []
      )
  },
  {
    id: "screen-orientation-questions",
    maxScore: 10,
    summary:
      "Every workflow screen must answer where am I, how did I get here, what do I click next, and what does this do.",
    sourceRefs: [
      "Cognitive walkthrough method",
      "NN/g usability heuristic: recognition rather than recall",
      "docs/designer-hci-knowledge-base.md#workflow-and-information-architecture",
      "docs/workflows/workflow-map.md#screen-orientation-questions"
    ],
    evaluate: (map) =>
      allSurfaces(map).flatMap((workflow) => {
        const findings: WorkflowRubricFinding[] = [];
        const primaryAction = workflow.userActions.find((action) => action.isPrimary);

        screenQuestionFields.forEach(([field, label]) => {
          if (!workflow.screenQuestions[field].trim()) {
            findings.push(finding(workflow, `Workflow must answer: ${label}.`));
          }
        });

        if (
          primaryAction &&
          !workflow.screenQuestions.whatDoIClickNext.includes(primaryAction.label)
        ) {
          findings.push(
            finding(
              workflow,
              `Workflow next-click answer must name primary action ${primaryAction.label}.`,
              primaryAction
            )
          );
        }

        return findings;
      })
  },
  {
    id: "market-evidence-traceability",
    maxScore: 10,
    summary:
      "Every workflow surface must cite market or platform evidence so product flow choices stay grounded.",
    sourceRefs: [
      "docs/workflows/market-backed-workflow.md",
      "docs/designer-hci-knowledge-base.md#workflow-structure"
    ],
    evaluate: (map) =>
      allSurfaces(map)
        .filter((workflow) => workflow.marketEvidenceRefs.length === 0)
        .map((workflow) => finding(workflow, "Workflow needs market evidence references."))
  },
  {
    id: "test-evidence-traceability",
    maxScore: 12,
    summary:
      "Every workflow surface must cite test evidence so changes are traceable through the harness.",
    sourceRefs: [
      "docs/testing-governance.md#workflow-map-governance",
      "docs/adr/0001-testing-governance-harness.md"
    ],
    evaluate: (map) =>
      allSurfaces(map)
        .filter((workflow) => workflow.testEvidence.length === 0)
        .map((workflow) => finding(workflow, "Workflow needs test evidence."))
  }
];

export const scoreWorkflowMapWithRubric = (
  map: WorkflowMap,
  rubric: readonly WorkflowRubricCriterion[] = defaultWorkflowAuditRubric
): WorkflowAuditScorecard => {
  const criteria = rubric.map((criterion): WorkflowAuditCriterionResult => {
    const findings = criterion.evaluate(map);
    const status = statusForFindings(findings);
    return {
      findings,
      id: criterion.id,
      maxScore: criterion.maxScore,
      score: status === "pass" ? criterion.maxScore : 0,
      sourceRefs: criterion.sourceRefs,
      status,
      summary: criterion.summary
    };
  });
  const maxScore = criteria.reduce((total, criterion) => total + criterion.maxScore, 0);
  const score = criteria.reduce((total, criterion) => total + criterion.score, 0);

  return {
    criteria,
    manualReviewPrompts: defaultWorkflowManualReviewPrompts,
    overall: {
      maxScore,
      percent: maxScore === 0 ? 0 : Math.round((score / maxScore) * 100),
      score
    }
  };
};

export const defaultWorkflowManualReviewPrompts: readonly WorkflowManualReviewPrompt[] = [
  {
    dimension: "Cognitive walkthrough",
    prompt:
      "Have a designer, developer, and PM walk through Overview -> Connect -> Link -> Prepare -> Map -> Generate -> Sync -> Verify -> Status and record where the next action is not obvious.",
    sourceRefs: ["Cognitive walkthrough method", "docs/designer-hci-knowledge-base.md#research-validation"]
  },
  {
    dimension: "Accessibility",
    prompt:
      "Run keyboard and screen-reader smoke checks for workflow navigation, setup wizard, Pending Sync, codegen actions, and Visual QA overlay controls.",
    sourceRefs: ["WCAG 2.2", "WAI-ARIA Authoring Practices Guide"]
  },
  {
    dimension: "Fitts and motor effort",
    prompt:
      "Review whether frequent controls are close to their context and remain stable through loading, resizing, and compact panel states.",
    sourceRefs: ["Fitts's Law", "docs/designer-hci-knowledge-base.md#fittss-law-and-motor-effort"]
  },
  {
    dimension: "FMEA",
    prompt:
      "For each provider-write and local-write action, review severity, likelihood, detectability, and recovery cost before release.",
    sourceRefs: ["FMEA risk review", "docs/workflows/workflow-audit-method.md"]
  }
];

const actionFindings = (
  map: WorkflowMap,
  evaluate: (
    workflow: WorkflowSurface,
    action: WorkflowAction
  ) => readonly WorkflowRubricFinding[]
): readonly WorkflowRubricFinding[] =>
  allSurfaces(map).flatMap((workflow) =>
    [...workflow.userActions, ...workflow.systemActions].flatMap((action) =>
      evaluate(workflow, action)
    )
  );

const allSurfaces = (map: WorkflowMap): readonly WorkflowSurface[] => [
  ...map.workflows,
  ...map.auxiliarySurfaces
];

const statusForFindings = (
  findings: readonly WorkflowRubricFinding[]
): WorkflowAuditCriterionStatus => {
  if (findings.length === 0) {
    return "pass";
  }

  return findings.some((finding) => finding.severity === "error") ? "fail" : "warning";
};

const actionNeedsFeedback = (action: WorkflowAction): boolean =>
  action.kind !== "configuration" && action.kind !== "navigation";

const hasCompleteFeedback = (action: WorkflowAction): boolean =>
  Boolean(action.feedback?.pending.trim()) &&
  Boolean(action.feedback?.success.trim()) &&
  Boolean(action.feedback?.failure.trim());

const hasRecoveryActions = (action: WorkflowAction): boolean =>
  (action.recoveryActions ?? []).length > 0;

const isWriteLikeAction = (action: WorkflowAction): boolean =>
  action.kind === "provider-write" || action.kind === "local-write" || action.kind === "sync";

const isDestructiveAction = (action: WorkflowAction): boolean =>
  /clear|discard|delete|remove|reset|overwrite/i.test(`${action.id} ${action.label}`);

const isSecurityRelevantAction = (action: WorkflowAction): boolean =>
  action.requiresProvider ||
  action.kind === "diagnostic" ||
  action.kind === "provider-write" ||
  /credential|token|diagnostic|url|origin|manifest|staging|oauth/i.test(
    `${action.id} ${action.label}`
  );

const finding = (
  workflow: WorkflowSurface,
  message: string,
  action?: WorkflowAction
): WorkflowRubricFinding => ({
  actionId: action?.id,
  message,
  severity: "error",
  workflowId: workflow.id
});
