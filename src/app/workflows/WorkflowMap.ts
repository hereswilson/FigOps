export type WorkflowId =
  | "home"
  | "settings"
  | "tasks"
  | "code"
  | "map"
  | "generate"
  | "sync"
  | "qa"
  | "status";

export type WorkflowActionKind =
  | "comparison"
  | "configuration"
  | "diagnostic"
  | "generation"
  | "local-write"
  | "navigation"
  | "provider-read"
  | "provider-write"
  | "sync"
  | "visual-review";

export type WorkflowOwnerSlice =
  | "app"
  | "code-generation"
  | "documentation-management"
  | "implementation-intake"
  | "settings-management"
  | "task-management"
  | "visual-qa";

export interface WorkflowActionFeedback {
  readonly pending: string;
  readonly success: string;
  readonly failure: string;
}

export interface WorkflowAction {
  readonly backendAssisted?: boolean;
  readonly confirmation?: string;
  readonly feedback?: WorkflowActionFeedback;
  readonly id: string;
  readonly isPrimary?: boolean;
  readonly kind: WorkflowActionKind;
  readonly label: string;
  readonly ownerSlice: WorkflowOwnerSlice;
  readonly recoveryActions?: readonly string[];
  readonly requiredCapabilities?: readonly string[];
  readonly requiresBackend?: boolean;
  readonly requiresProvider?: boolean;
}

export interface WorkflowCondition {
  readonly description: string;
  readonly id: string;
}

export interface WorkflowState {
  readonly description: string;
  readonly id: string;
  readonly recoveryActions?: readonly string[];
}

export interface WorkflowTransition {
  readonly label: string;
  readonly opensSync?: boolean;
  readonly target: WorkflowId | "sync-center";
}

export interface WorkflowNextAction {
  readonly label: string;
  readonly opensSync?: boolean;
  readonly target: WorkflowId;
}

export interface WorkflowScreenQuestions {
  readonly whereAmI: string;
  readonly howDidIGetHere: string;
  readonly whatDoIClickNext: string;
  readonly whatDoesThisDo: string;
}

export interface WorkflowDefinition {
  readonly description: string;
  readonly entryConditions: readonly WorkflowCondition[];
  readonly errorStates: readonly WorkflowState[];
  readonly exitTransitions: readonly WorkflowTransition[];
  readonly id: WorkflowId;
  readonly marketEvidenceRefs: readonly string[];
  readonly nextAction: WorkflowNextAction;
  readonly panelLabel: string;
  readonly primaryGoal: string;
  readonly screenQuestions: WorkflowScreenQuestions;
  readonly stepId: string;
  readonly stepLabel: string;
  readonly successStates: readonly WorkflowState[];
  readonly systemActions: readonly WorkflowAction[];
  readonly testEvidence: readonly string[];
  readonly userActions: readonly WorkflowAction[];
}

export interface WorkflowAuxiliarySurfaceDefinition
  extends Omit<WorkflowDefinition, "id"> {
  readonly id: "sync-center";
}

export interface WorkflowMap {
  readonly auxiliarySurfaces: readonly WorkflowAuxiliarySurfaceDefinition[];
  readonly version: 1;
  readonly workflows: readonly WorkflowDefinition[];
}

export interface WorkflowStep {
  readonly description: string;
  readonly id: string;
  readonly label: string;
  readonly target: WorkflowId;
}

export type ProductActivationMilestoneId =
  | "connect-provider"
  | "link-real-work-item"
  | "read-acceptance-criteria"
  | "generate-first-handoff-package"
  | "review-pending-sync"
  | "verify-build-or-record-qa-decision";

export interface ProductActivationMilestone {
  readonly actionId: string;
  readonly evidenceRequired: readonly string[];
  readonly id: ProductActivationMilestoneId;
  readonly label: string;
  readonly releaseRule: string;
  readonly sourceRefs: readonly string[];
  readonly successStateId: string;
  readonly valueSignal: string;
  readonly workflowId: WorkflowId;
}

const FIGMA_JIRA_EVIDENCE = "https://help.figma.com/hc/en-us/articles/360039827834-Jira-and-Figma";
const FIGMA_CODE_CONNECT_EVIDENCE = "https://developers.figma.com/docs/code-connect/";
const FIGMA_CODEGEN_EVIDENCE = "https://developers.figma.com/docs/plugins/codegen-plugins/";
const FIGMA_DEV_RESOURCE_EVIDENCE = "https://developers.figma.com/docs/plugins/api/DevResource/";
const TOKENS_STUDIO_SYNC_EVIDENCE = "https://docs.tokens.studio/token-storage/remote/";
const ANIMA_CODE_SETTINGS_EVIDENCE = "https://docs.animaapp.com/docs/1-code-settings";
const LOCIFY_WORKFLOW_EVIDENCE = "https://www.dev.locofy.ai/docs/classic/";
const STORYBOOK_DESIGN_INTEGRATION_EVIDENCE = "https://storybook.js.org/docs/sharing/design-integrations/";
const STORY_TO_DESIGN_EVIDENCE = "https://story.to.design/";
const GITFIG_EVIDENCE = "https://gitfig.com/";
const UXPIN_MERGE_STORYBOOK_EVIDENCE = "https://www.uxpin.com/merge/storybook-integration";
const SUPERNOVA_VARIABLES_EVIDENCE =
  "https://www.supernova.io/guides/supernova-figma-variables-playbook/2-connecting-to-supernova/syncing-figma-variables-with-supernova";

export const workflowMap: WorkflowMap = {
  version: 1,
  workflows: [
    {
      id: "home",
      stepId: "overview",
      stepLabel: "Overview",
      panelLabel: "Overview",
      description: "Review current-file status and the next useful move.",
      primaryGoal: "Orient the user around the selected frame, linked task, and pending sync state.",
      nextAction: { label: "Next: Connect", target: "settings" },
      screenQuestions: {
        whereAmI: "You are in Overview, the current-file starting point.",
        howDidIGetHere: "You opened FigOps, returned from another stage, or completed the workflow loop.",
        whatDoIClickNext: "Click Connect providers when setup is needed, or use the shown contextual action for the selected frame.",
        whatDoesThisDo:
          "Overview summarizes selection, linked task, and pending sync state so the next move is obvious."
      },
      entryConditions: [
        { id: "plugin-open", description: "The plugin UI is open in a Figma file." },
        {
          id: "selection-readable",
          description: "The plugin can read the current selection or safely show a no-selection state."
        }
      ],
      userActions: [
        {
          id: "connect-providers",
          label: "Connect providers",
          kind: "navigation",
          isPrimary: true,
          ownerSlice: "app"
        },
        {
          id: "link-selected-frame",
          label: "Link selected frame",
          kind: "navigation",
          ownerSlice: "app"
        },
        {
          id: "sync-pending-work",
          label: "Sync pending work",
          kind: "sync",
          ownerSlice: "task-management",
          feedback: {
            pending: "Retrying pending sync item.",
            success: "Pending Sync item retried.",
            failure: "Pending Sync item could not be retried."
          },
          recoveryActions: ["Retry", "Discard", "Copy safe diagnostics"]
        }
      ],
      systemActions: [
        {
          id: "read-current-selection",
          label: "Read current selection",
          kind: "provider-read",
          ownerSlice: "code-generation",
          feedback: {
            pending: "Reading current selection.",
            success: "Current selection read.",
            failure: "Current selection could not be read."
          },
          recoveryActions: ["Select a frame", "Use workflow navigation"]
        },
        {
          id: "read-linked-task-summary",
          label: "Read linked task summary",
          kind: "provider-read",
          ownerSlice: "task-management",
          requiresProvider: true,
          requiredCapabilities: ["issue-tracking"],
          feedback: {
            pending: "Checking linked task.",
            success: "Linked task loaded.",
            failure: "Linked task could not be loaded."
          },
          recoveryActions: ["Open Link", "Use last-known data"]
        }
      ],
      successStates: [
        { id: "next-action-visible", description: "The next useful action is visible." },
        { id: "selection-state-visible", description: "Selection and task-link status are visible." }
      ],
      errorStates: [
        {
          id: "selection-unavailable",
          description: "No usable frame is selected.",
          recoveryActions: ["Select a frame", "Connect providers"]
        },
        {
          id: "pending-sync-needs-attention",
          description: "Pending Sync items need retry or discard.",
          recoveryActions: ["Open Pending Sync", "Retry", "Discard"]
        }
      ],
      exitTransitions: [
        { label: "Connect providers", target: "settings" },
        { label: "Link selected frame", target: "tasks" },
        { label: "Prepare handoff", target: "code" },
        { label: "Open Pending Sync", target: "sync" }
      ],
      marketEvidenceRefs: [
        FIGMA_JIRA_EVIDENCE,
        FIGMA_CODE_CONNECT_EVIDENCE,
        STORYBOOK_DESIGN_INTEGRATION_EVIDENCE
      ],
      testEvidence: ["tests/ui/workflow-shell.test.tsx", "tests/app/workflow-map.test.ts"]
    },
    {
      id: "settings",
      stepId: "connect",
      stepLabel: "Connect",
      panelLabel: "Connect",
      description: "Validate provider access and capabilities.",
      primaryGoal:
        "Use a guided setup wizard to configure provider access, run diagnostics, and save local settings safely.",
      nextAction: { label: "Next: Link", target: "tasks" },
      screenQuestions: {
        whereAmI: "You are in Connect, the provider setup and diagnostics stage.",
        howDidIGetHere: "You came here from Overview or because a provider action needs credentials or capability checks.",
        whatDoIClickNext: "Click Run diagnostics after choosing providers and entering the required local credentials.",
        whatDoesThisDo:
          "Connect verifies access, token scopes, manifest domains, provider capabilities, support-safe diagnostics, and manifest-domain review needs before handoff work starts."
      },
      entryConditions: [
        { id: "provider-choice-needed", description: "The user needs issue/source/doc providers." }
      ],
      userActions: [
        {
          id: "choose-providers",
          label: "Choose providers",
          kind: "configuration",
          ownerSlice: "settings-management"
        },
        {
          id: "enter-credentials",
          label: "Enter credentials",
          kind: "configuration",
          ownerSlice: "settings-management",
          feedback: {
            pending: "Checking credential fields.",
            success: "Credential fields are ready for diagnostics.",
            failure: "Credential fields need validation before diagnostics."
          },
          recoveryActions: ["Validate credential format", "Clear stored credentials", "Copy safe diagnostics"]
        },
        {
          id: "run-diagnostics",
          label: "Run diagnostics",
          kind: "diagnostic",
          isPrimary: true,
          ownerSlice: "settings-management",
          requiresProvider: true,
          requiredCapabilities: ["provider-diagnostics", "permission-probe"],
          feedback: {
            pending: "Running connection diagnostics.",
            success: "Connection diagnostics completed.",
            failure: "Connection diagnostics could not complete."
          },
          recoveryActions: ["Review token scopes", "Review manifest domains", "Copy safe diagnostics"]
        },
        {
          id: "save-settings",
          label: "Save",
          kind: "local-write",
          ownerSlice: "settings-management",
          feedback: {
            pending: "Saving settings.",
            success: "Settings saved.",
            failure: "Settings could not be saved."
          },
          recoveryActions: ["Fix invalid JSON", "Clear stored credentials"]
        },
        {
          id: "clear-credentials",
          label: "Clear stored credentials",
          kind: "local-write",
          ownerSlice: "settings-management",
          confirmation: "Confirm clearing stored credentials.",
          feedback: {
            pending: "Clearing stored credentials.",
            success: "Stored credentials cleared.",
            failure: "Stored credentials could not be cleared."
          },
          recoveryActions: ["Try again", "Review local storage diagnostics"]
        }
      ],
      systemActions: [
        {
          id: "load-local-settings",
          label: "Load local settings",
          kind: "provider-read",
          ownerSlice: "settings-management",
          feedback: {
            pending: "Loading saved settings.",
            success: "Saved settings loaded.",
            failure: "Saved settings could not be loaded."
          },
          recoveryActions: ["Use defaults", "Clear malformed local settings"]
        }
      ],
      successStates: [
        { id: "settings-ready", description: "Settings can be saved or used for provider work." },
        {
          id: "capabilities-visible",
          description:
            "Provider capabilities, degraded states, support-safe diagnostics, and manifest-domain review cues are visible."
        }
      ],
      errorStates: [
        {
          id: "invalid-credentials",
          description: "Credentials are missing, malformed, or lack required scope.",
          recoveryActions: ["Update token", "Run diagnostics", "Copy safe diagnostics"]
        },
        {
          id: "manifest-domain-blocked",
          description: "The provider host is not allowed by the Figma manifest.",
          recoveryActions: ["Update manifest network access", "Use an allowed provider host"]
        }
      ],
      exitTransitions: [
        { label: "Link", target: "tasks" },
        { label: "Overview", target: "home" }
      ],
      marketEvidenceRefs: [
        FIGMA_JIRA_EVIDENCE,
        TOKENS_STUDIO_SYNC_EVIDENCE,
        ANIMA_CODE_SETTINGS_EVIDENCE
      ],
      testEvidence: [
        "tests/ui/settings-workflow-configuration.test.tsx",
        "tests/settings-management/connection-diagnostics.test.ts"
      ]
    },
    {
      id: "tasks",
      stepId: "link-task",
      stepLabel: "Link",
      panelLabel: "Link",
      description: "Attach the selected frame to work item context.",
      primaryGoal:
        "Link the canvas to task context, read acceptance criteria, and push safe task updates.",
      nextAction: { label: "Next: Prepare", target: "code" },
      screenQuestions: {
        whereAmI: "You are in Link, the stage that connects a selected frame to work item context.",
        howDidIGetHere: "You came here after provider setup, from Overview with a selected frame, or from a relaunch work-item shortcut.",
        whatDoIClickNext: "Click Fetch task after entering or confirming the ticket ID/key.",
        whatDoesThisDo:
          "Link loads acceptance criteria and task/source-control context so design work stays tied to the tracked item."
      },
      entryConditions: [
        { id: "provider-access", description: "Issue-tracker settings are available." },
        { id: "task-reference", description: "A task ID or selected-frame link can be resolved." }
      ],
      userActions: [
        {
          id: "fetch-linked-task",
          label: "Fetch task",
          kind: "provider-read",
          isPrimary: true,
          ownerSlice: "task-management",
          requiresProvider: true,
          requiredCapabilities: ["issue-tracking", "acceptance-criteria"],
          feedback: {
            pending: "Loading task context.",
            success: "Task context loaded.",
            failure: "Task context could not be loaded."
          },
          recoveryActions: ["Use last-known task data", "Run diagnostics"]
        },
        {
          id: "link-canvas-task",
          label: "Link selected frame",
          kind: "local-write",
          ownerSlice: "task-management",
          feedback: {
            pending: "Linking selected frame.",
            success: "Selected frame linked.",
            failure: "Selected frame could not be linked."
          },
          recoveryActions: ["Select a frame", "Try again"]
        },
        {
          id: "add-comment",
          label: "Add comment",
          kind: "provider-write",
          ownerSlice: "task-management",
          requiresProvider: true,
          requiredCapabilities: ["comments.write"],
          feedback: {
            pending: "Adding task comment.",
            success: "Task comment added.",
            failure: "Task comment could not be added."
          },
          recoveryActions: ["Queue for sync", "Retry", "Discard"]
        },
        {
          id: "push-handoff-status",
          label: "Push handoff status",
          kind: "provider-write",
          ownerSlice: "task-management",
          requiresProvider: true,
          requiredCapabilities: ["handoff-status.write"],
          feedback: {
            pending: "Pushing handoff status.",
            success: "Handoff status pushed.",
            failure: "Handoff status could not be pushed."
          },
          recoveryActions: ["Queue for sync", "Retry", "Discard"]
        },
        {
          id: "link-branch",
          label: "Link branch",
          kind: "provider-write",
          ownerSlice: "task-management",
          requiresProvider: true,
          requiredCapabilities: ["branches.write"],
          feedback: {
            pending: "Linking branch.",
            success: "Branch linked.",
            failure: "Branch could not be linked."
          },
          recoveryActions: ["Queue for sync", "Retry", "Discard"]
        }
      ],
      systemActions: [
        {
          id: "merge-source-control-feed",
          label: "Merge source-control feed",
          kind: "provider-read",
          ownerSlice: "task-management",
          requiresProvider: true,
          requiredCapabilities: ["pull-requests.read", "commits.read", "branches.read"],
          feedback: {
            pending: "Loading source-control status.",
            success: "Source-control status loaded.",
            failure: "Source-control status could not be loaded."
          },
          recoveryActions: ["Use last-known source-control data", "Run diagnostics"]
        }
      ],
      successStates: [
        { id: "selected-frame-linked", description: "Selected frame is linked to work item context." },
        { id: "acceptance-criteria-visible", description: "Acceptance criteria are readable." },
        { id: "development-status-visible", description: "PR, commit, and branch status are visible." }
      ],
      errorStates: [
        {
          id: "task-not-found",
          description: "The task ID cannot be resolved by the configured provider.",
          recoveryActions: ["Check task ID", "Run diagnostics"]
        },
        {
          id: "write-queued",
          description: "A write failed safely and is queued for local retry.",
          recoveryActions: ["Open Pending Sync", "Retry", "Discard"]
        }
      ],
      exitTransitions: [
        { label: "Prepare", target: "code" },
        { label: "Open Pending Sync", target: "sync" },
        { label: "Connect", target: "settings" }
      ],
      marketEvidenceRefs: [
        FIGMA_JIRA_EVIDENCE,
        FIGMA_DEV_RESOURCE_EVIDENCE,
        GITFIG_EVIDENCE
      ],
      testEvidence: [
        "tests/task-management/task-management-core.test.ts",
        "tests/ui/task-panel-doctrine-pass.test.tsx"
      ]
    },
    {
      id: "code",
      stepId: "prepare",
      stepLabel: "Prepare",
      panelLabel: "Prepare",
      description: "Scan readiness before mapping, generation, and sync.",
      primaryGoal: "Review selected-frame readiness, tokens, and component-map inputs before output.",
      nextAction: { label: "Next: Map", target: "map" },
      screenQuestions: {
        whereAmI: "You are in Prepare, the readiness check before mapping and generation.",
        howDidIGetHere: "You came here after linking a task or choosing to inspect the selected frame from Overview.",
        whatDoIClickNext: "Click Analyze selection to check frame readiness, tokens, and handoff package state.",
        whatDoesThisDo:
          "Prepare finds selection, token, and component-map issues before output is generated or synced."
      },
      entryConditions: [
        { id: "selection-or-snapshot", description: "A selected frame or provided snapshot is available." }
      ],
      userActions: [
        {
          id: "generate-snippet",
          label: "Generate",
          kind: "generation",
          ownerSlice: "code-generation",
          feedback: {
            pending: "Generating snippet.",
            success: "Snippet generated.",
            failure: "Snippet could not be generated."
          },
          recoveryActions: ["Select a frame", "Review component map"]
        },
        {
          id: "analyze-selection",
          label: "Analyze selection",
          kind: "generation",
          isPrimary: true,
          ownerSlice: "code-generation",
          feedback: {
            pending: "Analyzing selection.",
            success: "Selection analyzed.",
            failure: "Selection could not be analyzed."
          },
          recoveryActions: ["Select a frame", "Review token inspector"]
        },
        {
          id: "copy-snippet",
          label: "Copy",
          kind: "local-write",
          ownerSlice: "code-generation",
          feedback: {
            pending: "Copying snippet.",
            success: "Snippet copied.",
            failure: "Snippet could not be copied."
          },
          recoveryActions: ["Select snippet text manually"]
        }
      ],
      systemActions: [
        {
          id: "load-component-map",
          label: "Load component map",
          kind: "provider-read",
          ownerSlice: "settings-management",
          feedback: {
            pending: "Loading component map.",
            success: "Component map loaded.",
            failure: "Component map could not be loaded."
          },
          recoveryActions: ["Open Connect", "Use unmapped fallback output"]
        }
      ],
      successStates: [
        { id: "readiness-visible", description: "Selection readiness warnings and next steps are visible." },
        { id: "handoff-package-visible", description: "Handoff package readiness is visible." }
      ],
      errorStates: [
        {
          id: "invalid-snapshot",
          description: "The selected design cannot be converted into a valid handoff model.",
          recoveryActions: ["Select a frame", "Review readiness warnings"]
        },
        {
          id: "unsupported-framework",
          description: "The selected framework cannot produce output for this snapshot.",
          recoveryActions: ["Choose a different framework", "Review component map"]
        }
      ],
      exitTransitions: [
        { label: "Map", target: "map" },
        { label: "Link", target: "tasks" }
      ],
      marketEvidenceRefs: [
        FIGMA_CODEGEN_EVIDENCE,
        FIGMA_CODE_CONNECT_EVIDENCE,
        SUPERNOVA_VARIABLES_EVIDENCE
      ],
      testEvidence: [
        "tests/code-generation/code-generation.test.ts",
        "tests/ui/codegen-progressive-disclosure.test.tsx"
      ]
    },
    {
      id: "map",
      stepId: "map",
      stepLabel: "Map",
      panelLabel: "Map",
      description: "Map design components, tokens, and stories to implementation references.",
      primaryGoal:
        "Review component-map suggestions, implementation references, and design-to-code differences before generation.",
      nextAction: { label: "Next: Generate", target: "generate" },
      screenQuestions: {
        whereAmI: "You are in Map, the stage that connects design components to implementation references.",
        howDidIGetHere: "You came here after preparing the selected frame or when implementation/source mapping needs review.",
        whatDoIClickNext: "Click Build Component Map to create reviewable mapping suggestions.",
        whatDoesThisDo:
          "Map turns component, token, Storybook, and build-source evidence into approved design-to-code mappings."
      },
      entryConditions: [
        { id: "design-model", description: "A design AST or selected-frame model is available." },
        { id: "implementation-source", description: "Implementation source, Storybook stories, or component mappings can be loaded." }
      ],
      userActions: [
        {
          id: "compare-build",
          label: "Compare build",
          kind: "comparison",
          ownerSlice: "implementation-intake",
          feedback: {
            pending: "Comparing build source.",
            success: "Build comparison completed.",
            failure: "Build comparison could not complete."
          },
          recoveryActions: ["Review source format", "Use component map suggestions"]
        },
        {
          id: "build-component-map",
          label: "Build Component Map",
          kind: "generation",
          isPrimary: true,
          ownerSlice: "implementation-intake",
          feedback: {
            pending: "Building component map suggestions.",
            success: "Component map suggestions built.",
            failure: "Component map suggestions could not be built."
          },
          recoveryActions: ["Review source format", "Use existing component map"]
        }
      ],
      systemActions: [
        {
          id: "group-implementation-differences",
          label: "Group implementation differences",
          kind: "comparison",
          ownerSlice: "implementation-intake",
          feedback: {
            pending: "Grouping differences.",
            success: "Differences grouped.",
            failure: "Differences could not be grouped."
          },
          recoveryActions: ["Review raw differences"]
        }
      ],
      successStates: [
        { id: "differences-grouped", description: "Differences are grouped by actionable category." },
        { id: "mapping-suggestions-visible", description: "Component-map suggestions show reason, confidence, and implementation references." }
      ],
      errorStates: [
        {
          id: "source-parse-failed",
          description: "The build source cannot be parsed by the selected framework parser.",
          recoveryActions: ["Check build source", "Choose another framework"]
        }
      ],
      exitTransitions: [
        { label: "Generate", target: "generate" },
        { label: "Prepare", target: "code" }
      ],
      marketEvidenceRefs: [
        FIGMA_CODE_CONNECT_EVIDENCE,
        STORYBOOK_DESIGN_INTEGRATION_EVIDENCE,
        STORY_TO_DESIGN_EVIDENCE,
        UXPIN_MERGE_STORYBOOK_EVIDENCE
      ],
      testEvidence: [
        "tests/implementation-intake/implementation-intake.test.ts",
        "tests/ui/competitive-productization.test.tsx"
      ]
    },
    {
      id: "generate",
      stepId: "generate",
      stepLabel: "Generate",
      panelLabel: "Generate",
      description: "Generate framework-specific snippets and handoff artifacts.",
      primaryGoal:
        "Create a design-system-backed, reviewable handoff package from the approved map so the team can inspect demos before memos.",
      nextAction: { label: "Next: Sync", target: "sync" },
      screenQuestions: {
        whereAmI: "You are in Generate, the stage that creates framework-specific snippets and handoff artifacts.",
        howDidIGetHere: "You came here after mapping design components or when output is ready to create.",
        whatDoIClickNext: "Click Generate after confirming the target framework and current selection.",
        whatDoesThisDo:
          "Generate creates code snippets and reviewable handoff package artifacts from the selected design, design-system-backed mappings, and approved mappings."
      },
      entryConditions: [
        { id: "approved-map-or-selection", description: "A selected frame or approved component map is available." },
        { id: "target-framework-selected", description: "A target framework and compiler strategy are selected." }
      ],
      userActions: [
        {
          id: "generate-snippet",
          label: "Generate",
          kind: "generation",
          isPrimary: true,
          ownerSlice: "code-generation",
          feedback: {
            pending: "Generating snippet.",
            success: "Snippet generated.",
            failure: "Snippet could not be generated."
          },
          recoveryActions: ["Select a frame", "Review component map"]
        },
        {
          id: "copy-snippet",
          label: "Copy",
          kind: "local-write",
          ownerSlice: "code-generation",
          feedback: {
            pending: "Copying snippet.",
            success: "Snippet copied.",
            failure: "Snippet could not be copied."
          },
          recoveryActions: ["Select snippet text manually"]
        }
      ],
      systemActions: [
        {
          id: "load-codegen-preferences",
          label: "Load codegen preferences",
          kind: "provider-read",
          ownerSlice: "settings-management",
          feedback: {
            pending: "Loading code generation preferences.",
            success: "Code generation preferences loaded.",
            failure: "Code generation preferences could not be loaded."
          },
          recoveryActions: ["Open Connect", "Use default framework"]
        }
      ],
      successStates: [
        { id: "snippet-visible", description: "A target framework snippet is visible." },
        {
          id: "handoff-artifacts-visible",
          description:
            "A design-system-backed reviewable handoff package is visible so the team can inspect demos before memos."
        }
      ],
      errorStates: [
        {
          id: "generation-failed",
          description: "The selected design cannot produce a valid snippet for the target framework.",
          recoveryActions: ["Review component map", "Choose another framework"]
        }
      ],
      exitTransitions: [
        { label: "Sync", target: "sync" },
        { label: "Map", target: "map" }
      ],
      marketEvidenceRefs: [
        FIGMA_CODEGEN_EVIDENCE,
        FIGMA_CODE_CONNECT_EVIDENCE,
        STORYBOOK_DESIGN_INTEGRATION_EVIDENCE,
        ANIMA_CODE_SETTINGS_EVIDENCE,
        LOCIFY_WORKFLOW_EVIDENCE
      ],
      testEvidence: [
        "tests/code-generation/code-generation.test.ts",
        "tests/ui/codegen-progressive-disclosure.test.tsx"
      ]
    },
    {
      id: "sync",
      stepId: "sync",
      stepLabel: "Sync",
      panelLabel: "Sync",
      description: "Review diffs, publish documentation, and replay Pending Sync work.",
      primaryGoal:
        "Publish handoff documentation, retry Pending Sync items, or stage updates without losing local work.",
      nextAction: { label: "Next: Verify", target: "qa" },
      screenQuestions: {
        whereAmI: "You are in Sync, the documentation publishing and provider-write staging stage.",
        howDidIGetHere: "You came here after generating artifacts, from pending sync alerts, or when provider writes need review.",
        whatDoIClickNext:
          "Click Retry for Pending Sync items that should be replayed, publish generated documentation, or discard work that should not be sent.",
        whatDoesThisDo:
          "Sync protects local work by making documentation publishing, Pending Sync items, staged pushes, retry state, and safe diagnostics visible."
      },
      entryConditions: [
        { id: "queued-or-stageable-work", description: "Pending Sync items or stageable provider updates may exist." }
      ],
      userActions: [
        {
          id: "retry-queued-write",
          label: "Retry",
          kind: "sync",
          isPrimary: true,
          ownerSlice: "task-management",
          feedback: {
            pending: "Retrying Pending Sync item.",
            success: "Pending Sync item retried.",
            failure: "Pending Sync item could not be retried."
          },
          recoveryActions: ["Try again", "Discard", "Copy safe diagnostics"]
        },
        {
          id: "discard-queued-write",
          label: "Discard",
          kind: "local-write",
          ownerSlice: "task-management",
          confirmation: "Discarding a Pending Sync item removes it from local retry.",
          feedback: {
            pending: "Discarding Pending Sync item.",
            success: "Pending Sync item discarded.",
            failure: "Pending Sync item could not be discarded."
          },
          recoveryActions: ["Try again", "Copy safe diagnostics"]
        },
        {
          id: "push-design-spec",
          label: "Push design spec",
          kind: "provider-write",
          ownerSlice: "task-management",
          requiresProvider: true,
          requiredCapabilities: ["design-spec.write"],
          feedback: {
            pending: "Pushing design spec.",
            success: "Design spec pushed.",
            failure: "Design spec could not be pushed."
          },
          recoveryActions: ["Queue for sync", "Retry", "Discard"]
        },
        {
          id: "publish-documentation",
          label: "Publish documentation",
          kind: "provider-write",
          ownerSlice: "documentation-management",
          requiresProvider: true,
          requiredCapabilities: ["documentation.write"],
          feedback: {
            pending: "Publishing documentation.",
            success: "Documentation published.",
            failure: "Documentation could not be published."
          },
          recoveryActions: ["Check documentation provider setup", "Retry", "Copy markdown"]
        }
      ],
      systemActions: [
        {
          id: "load-outbox-read-model",
          label: "Load pending sync state",
          kind: "provider-read",
          ownerSlice: "task-management",
          feedback: {
            pending: "Loading pending sync state.",
            success: "Pending sync state loaded.",
            failure: "Pending sync state could not be loaded."
          },
          recoveryActions: ["Use local fallback", "Reopen plugin"]
        }
      ],
      successStates: [
        { id: "queued-work-visible", description: "Pending Sync labels and safe diagnostics are visible." },
        { id: "stageable-work-visible", description: "Design spec and status writes can be reviewed before push." },
        { id: "documentation-publish-visible", description: "Documentation publishing controls are reachable from Sync." }
      ],
      errorStates: [
        {
          id: "replay-failed",
          description: "A Pending Sync item still cannot be replayed.",
          recoveryActions: ["Retry later", "Discard", "Copy safe diagnostics"]
        }
      ],
      exitTransitions: [
        { label: "Verify", target: "qa" },
        { label: "Overview", target: "home" }
      ],
      marketEvidenceRefs: [
        TOKENS_STUDIO_SYNC_EVIDENCE,
        GITFIG_EVIDENCE,
        FIGMA_DEV_RESOURCE_EVIDENCE
      ],
      testEvidence: [
        "tests/ui/workflow-shell.test.tsx",
        "tests/documentation-management/documentation-management.test.tsx",
        "tests/task-management/outbox-application.test.ts"
      ]
    },
    {
      id: "qa",
      stepId: "verify",
      stepLabel: "Verify",
      panelLabel: "Verify",
      description: "Compare the live build visually and record QA decisions.",
      primaryGoal:
        "Load the live build, capture build comparison reviewable evidence, and record QA decisions safely.",
      nextAction: { label: "Next: Status", target: "status" },
      screenQuestions: {
        whereAmI: "You are in Verify, the live-build visual QA stage.",
        howDidIGetHere: "You came here after syncing handoff work or when the design needs comparison against a live build.",
        whatDoIClickNext: "Click Load preview after confirming the staging URL is allowed.",
        whatDoesThisDo:
          "Verify loads the build, supports ghost-overlay build comparison, and records reviewable evidence for visual QA decisions or mismatches."
      },
      entryConditions: [
        { id: "allowed-staging-url", description: "The target build URL is allowed and safe to embed." }
      ],
      userActions: [
        {
          id: "load-staging-url",
          label: "Load preview",
          kind: "visual-review",
          isPrimary: true,
          ownerSlice: "visual-qa",
          feedback: {
            pending: "Loading staging build.",
            success: "Staging build loaded.",
            failure: "Staging build could not be loaded."
          },
          recoveryActions: ["Check allowed origins", "Review CSP frame-ancestors"]
        },
        {
          id: "log-visual-mismatch",
          label: "Log mismatch",
          kind: "provider-write",
          ownerSlice: "visual-qa",
          requiresProvider: true,
          requiredCapabilities: ["comments.write"],
          feedback: {
            pending: "Recording visual mismatch.",
            success: "Visual mismatch recorded.",
            failure: "Visual mismatch could not be recorded."
          },
          recoveryActions: ["Queue for sync", "Retry", "Discard"]
        },
        {
          id: "approve-baseline",
          label: "Accept baseline",
          kind: "local-write",
          ownerSlice: "visual-qa",
          feedback: {
            pending: "Saving visual baseline decision.",
            success: "Visual baseline accepted.",
            failure: "Visual baseline decision could not be saved."
          },
          recoveryActions: ["Try again", "Keep existing baseline"]
        }
      ],
      systemActions: [
        {
          id: "sanitize-staging-url",
          label: "Validate staging URL",
          kind: "diagnostic",
          ownerSlice: "visual-qa",
          feedback: {
            pending: "Validating staging URL.",
            success: "Staging URL validated.",
            failure: "Staging URL is not allowed."
          },
          recoveryActions: ["Use an allowed origin", "Run diagnostics"]
        }
      ],
      successStates: [
        { id: "overlay-adjustable", description: "Ghost overlay can be adjusted by pointer or keyboard." },
        {
          id: "qa-decision-visible",
          description: "QA decision feedback and build comparison reviewable evidence are visible and recoverable."
        }
      ],
      errorStates: [
        {
          id: "iframe-blocked",
          description: "The staging build cannot be embedded because CSP or manifest policy blocks it.",
          recoveryActions: ["Review CSP frame-ancestors", "Use allowed origin"]
        },
        {
          id: "qa-write-queued",
          description: "A provider write failed safely and is queued for local retry.",
          recoveryActions: ["Open Pending Sync", "Retry", "Discard"]
        }
      ],
      exitTransitions: [
        { label: "Status", target: "status" },
        { label: "Sync", target: "sync" },
        { label: "Overview", target: "home" }
      ],
      marketEvidenceRefs: [
        STORYBOOK_DESIGN_INTEGRATION_EVIDENCE,
        STORY_TO_DESIGN_EVIDENCE,
        UXPIN_MERGE_STORYBOOK_EVIDENCE
      ],
      testEvidence: ["tests/visual-qa/visual-qa.test.ts", "tests/ui/async-action-guards.test.tsx"]
    },
    {
      id: "status",
      stepId: "status",
      stepLabel: "Status",
      panelLabel: "Status",
      description: "Review task, branch, commit, PR, and handoff status.",
      primaryGoal:
        "Review the linked work item, source-control feed, handoff status, provider scope, known limitations, and sales-assisted enterprise readiness.",
      nextAction: { label: "Next: Overview", target: "home" },
      screenQuestions: {
        whereAmI: "You are in Status, the final review of task, source-control, and handoff state.",
        howDidIGetHere: "You came here after visual verification or when development and handoff status need review.",
        whatDoIClickNext: "Click Fetch task to update task, branch, commit, PR, and provider-health context.",
        whatDoesThisDo:
          "Status confirms whether the work item, source-control activity, provider health, handoff status, provider scope, known limitations, and sales-assisted enterprise readiness are visible."
      },
      entryConditions: [
        { id: "linked-or-last-known-task", description: "A linked task or last-known task read model is available." }
      ],
      userActions: [
        {
          id: "refresh-status",
          label: "Fetch task",
          kind: "provider-read",
          isPrimary: true,
          ownerSlice: "task-management",
          requiresProvider: true,
          requiredCapabilities: ["issue-tracking", "pull-requests.read", "commits.read", "branches.read"],
          feedback: {
            pending: "Refreshing development status.",
            success: "Development status refreshed.",
            failure: "Development status could not be refreshed."
          },
          recoveryActions: ["Use last-known data", "Run diagnostics"]
        },
        {
          id: "push-handoff-status",
          label: "Push handoff status",
          kind: "provider-write",
          ownerSlice: "task-management",
          requiresProvider: true,
          requiredCapabilities: ["handoff-status.write"],
          feedback: {
            pending: "Pushing handoff status.",
            success: "Handoff status pushed.",
            failure: "Handoff status could not be pushed."
          },
          recoveryActions: ["Queue for sync", "Retry", "Discard"]
        }
      ],
      systemActions: [
        {
          id: "merge-source-control-feed",
          label: "Merge source-control feed",
          kind: "provider-read",
          ownerSlice: "task-management",
          requiresProvider: true,
          requiredCapabilities: ["pull-requests.read", "commits.read", "branches.read"],
          feedback: {
            pending: "Loading source-control status.",
            success: "Source-control status loaded.",
            failure: "Source-control status could not be loaded."
          },
          recoveryActions: ["Use last-known source-control data", "Run diagnostics"]
        },
        {
          id: "read-provider-health",
          label: "Read provider health",
          kind: "diagnostic",
          ownerSlice: "task-management",
          feedback: {
            pending: "Reading provider health.",
            success: "Provider health loaded.",
            failure: "Provider health could not be loaded."
          },
          recoveryActions: ["Run diagnostics", "Use degraded capabilities"]
        }
      ],
      successStates: [
        { id: "development-feed-visible", description: "PRs, commits, branches, and task state are visible." },
        {
          id: "handoff-state-visible",
          description:
            "Current handoff status, degraded capabilities, provider scope, known limitations, and sales-assisted enterprise readiness are visible."
        }
      ],
      errorStates: [
        {
          id: "source-control-unavailable",
          description: "Source-control status cannot be loaded from the configured provider.",
          recoveryActions: ["Use last-known data", "Run diagnostics"]
        },
        {
          id: "status-write-queued",
          description: "A status write failed safely and is queued for local retry.",
          recoveryActions: ["Open Sync", "Retry", "Discard"]
        }
      ],
      exitTransitions: [
        { label: "Overview", target: "home" },
        { label: "Sync", target: "sync" }
      ],
      marketEvidenceRefs: [
        FIGMA_JIRA_EVIDENCE,
        FIGMA_DEV_RESOURCE_EVIDENCE,
        GITFIG_EVIDENCE
      ],
      testEvidence: [
        "tests/task-management/task-management-core.test.ts",
        "tests/ui/task-panel-doctrine-pass.test.tsx"
      ]
    }
  ],
  auxiliarySurfaces: []
};

export const productActivationPath: readonly ProductActivationMilestone[] = [
  {
    id: "connect-provider",
    label: "Connect provider",
    workflowId: "settings",
    actionId: "run-diagnostics",
    successStateId: "capabilities-visible",
    valueSignal:
      "The user can see whether provider access is usable, degraded, or blocked before investing in handoff work.",
    evidenceRequired: [
      "settings diagnostics tests",
      "manual pilot walkthrough",
      "credentialed provider sandbox when provider support is claimed"
    ],
    releaseRule:
      "Pilot claims require actionable diagnostics for the configured provider and manifest-domain review for the target host.",
    sourceRefs: [
      "docs/product-activation-pilot-success.md",
      "docs/workflows/workflow-map.md"
    ]
  },
  {
    id: "link-real-work-item",
    label: "Link real work item",
    workflowId: "tasks",
    actionId: "link-canvas-task",
    successStateId: "selected-frame-linked",
    valueSignal:
      "The selected Figma frame is tied to a real tracked requirement instead of an abstract local note.",
    evidenceRequired: [
      "task linking tests",
      "manual Figma runtime evidence with a selected frame",
      "manual pilot walkthrough"
    ],
    releaseRule:
      "Do not claim activation if the target Figma environment cannot link a real or sandboxed work item to the selected frame.",
    sourceRefs: [
      "docs/product-activation-pilot-success.md",
      "docs/workflows/workflow-map.md"
    ]
  },
  {
    id: "read-acceptance-criteria",
    label: "Read acceptance criteria",
    workflowId: "tasks",
    actionId: "fetch-linked-task",
    successStateId: "acceptance-criteria-visible",
    valueSignal:
      "The designer can read PM/product requirements inside Figma without switching to the tracker.",
    evidenceRequired: [
      "task read and acceptance-criteria tests",
      "credentialed provider sandbox when provider read support is claimed",
      "manual pilot walkthrough"
    ],
    releaseRule:
      "Provider-specific release claims require fixture and sandbox evidence that acceptance criteria or equivalent requirement text renders safely.",
    sourceRefs: [
      "docs/product-activation-pilot-success.md",
      "docs/workflows/workflow-map.md"
    ]
  },
  {
    id: "generate-first-handoff-package",
    label: "Generate first handoff package",
    workflowId: "generate",
    actionId: "generate-snippet",
    successStateId: "handoff-artifacts-visible",
    valueSignal:
      "The selected design produces a reviewable handoff artifact a designer, PM, or developer can inspect.",
    evidenceRequired: [
      "code generation tests",
      "manual Figma runtime evidence for selected-node codegen",
      "manual pilot walkthrough"
    ],
    releaseRule:
      "Do not claim first-handoff activation until the package is generated from a real selected frame or explicitly scoped sandbox fixture.",
    sourceRefs: [
      "docs/product-activation-pilot-success.md",
      "docs/workflows/workflow-map.md"
    ]
  },
  {
    id: "review-pending-sync",
    label: "Review pending sync",
    workflowId: "sync",
    actionId: "retry-queued-write",
    successStateId: "queued-work-visible",
    valueSignal:
      "Failed or deferred writes are visible, recoverable, and safe instead of silently disappearing.",
    evidenceRequired: [
      "outbox and pending-sync tests",
      "manual pilot walkthrough",
      "credentialed provider sandbox for provider write claims"
    ],
    releaseRule:
      "Write-capable provider claims require retry/discard evidence and safe diagnostics before pilot promotion.",
    sourceRefs: [
      "docs/product-activation-pilot-success.md",
      "docs/workflows/workflow-map.md"
    ]
  },
  {
    id: "verify-build-or-record-qa-decision",
    label: "Verify build or record QA decision",
    workflowId: "qa",
    actionId: "load-staging-url",
    successStateId: "qa-decision-visible",
    valueSignal:
      "The handoff loop ends with build comparison evidence, a visual mismatch, or an explicit QA deferral.",
    evidenceRequired: [
      "visual QA tests",
      "manual Figma runtime evidence for the target preview path",
      "manual pilot walkthrough"
    ],
    releaseRule:
      "Do not claim visual QA activation when CSP, manifest access, or staging evidence is pending for the target environment.",
    sourceRefs: [
      "docs/product-activation-pilot-success.md",
      "docs/workflows/workflow-map.md"
    ]
  }
];

export const workflowStepsFromMap = (map: WorkflowMap): readonly WorkflowStep[] =>
  map.workflows.map((workflow) => ({
    id: workflow.stepId,
    label: workflow.stepLabel,
    target: workflow.id,
    description: workflow.description
  }));

export const workflowPanelLabelsFromMap = (
  map: WorkflowMap
): Record<WorkflowId, string> =>
  Object.fromEntries(
    map.workflows.map((workflow) => [workflow.id, workflow.panelLabel])
  ) as Record<WorkflowId, string>;

export const workflowNextActionFromMap = (
  map: WorkflowMap
): Record<WorkflowId, WorkflowNextAction> =>
  Object.fromEntries(
    map.workflows.map((workflow) => [workflow.id, workflow.nextAction])
  ) as Record<WorkflowId, WorkflowNextAction>;

export { auditWorkflowMap } from "./WorkflowAudit";
