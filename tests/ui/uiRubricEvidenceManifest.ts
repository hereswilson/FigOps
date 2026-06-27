import { workflowMap, type WorkflowDefinition } from "@app/workflows/WorkflowMap";

export const uiRubricCategoryIds = [
  "figma-runtime",
  "accessibility",
  "provider-sandbox",
  "visual-polish",
  "workflow-comprehension"
] as const;

export type UiRubricCategoryId = (typeof uiRubricCategoryIds)[number];

export type UiRubricEvidenceStatus =
  | "automated"
  | "manual-required"
  | "opt-in-live-required";

export interface UiRubricCategory {
  readonly acceptance: string;
  readonly id: UiRubricCategoryId;
  readonly label: string;
  readonly toolingBoundary: string;
}

export interface UiRubricSharedSurface {
  readonly id: string;
  readonly label: string;
}

export interface UiRubricEvidenceEntry {
  readonly acceptance: string;
  readonly automatedEvidenceRefs: readonly string[];
  readonly categoryId: UiRubricCategoryId;
  readonly manualEvidenceRefs: readonly string[];
  readonly status: UiRubricEvidenceStatus;
  readonly surfaceId: string;
  readonly targetScore: 5;
  readonly verificationCommands: readonly string[];
}

interface CategoryEvidenceDefaults {
  readonly automatedEvidenceRefs: readonly string[];
  readonly manualEvidenceRefs: readonly string[];
  readonly status: UiRubricEvidenceStatus;
  readonly verificationCommands: readonly string[];
}

export const uiRubricCategories = [
  {
    id: "figma-runtime",
    label: "Figma runtime",
    acceptance:
      "The view is covered by plugin preflight, manifest checks, bridge/runtime tests, and explicit real-Figma verification where automation ends.",
    toolingBoundary:
      "Local tests cover the runtime fake and package inspection; real Figma Desktop/Web import remains a manual release gate."
  },
  {
    id: "accessibility",
    label: "Accessibility",
    acceptance:
      "Controls have stable labels, roles, keyboard reachability, focus behavior, live feedback, and no obvious contrast or target-size regressions.",
    toolingBoundary:
      "Static and DOM tests cover deterministic accessibility rules; assistive-technology review remains a manual gate."
  },
  {
    id: "provider-sandbox",
    label: "Provider sandbox",
    acceptance:
      "Provider-backed actions are covered by mock/fixture contracts, redaction checks, and opt-in sandbox evidence before provider claims expand.",
    toolingBoundary:
      "Deterministic tests cover fixtures and contracts; live provider checks stay opt-in and credential-gated."
  },
  {
    id: "visual-polish",
    label: "Visual polish",
    acceptance:
      "Layouts are responsive, concise, overflow-safe, stable across important states, and backed by visual or browser evidence.",
    toolingBoundary:
      "Local visual-state and browser tests catch regressions; final designer judgment remains manual evidence."
  },
  {
    id: "workflow-comprehension",
    label: "Workflow comprehension",
    acceptance:
      "The view has one clear primary action, concise copy, visible recovery, no duplicate navigation, and workflow-map traceability.",
    toolingBoundary:
      "Workflow-map tests enforce deterministic clarity rules; usability walkthroughs remain manual evidence."
  }
] as const satisfies readonly UiRubricCategory[];

export const uiRubricSharedSurfaces = [
  { id: "app-shell", label: "App shell" },
  { id: "workflow-navigation", label: "Workflow navigation" },
  { id: "pending-sync-drawer", label: "Pending Sync drawer" },
  { id: "async-feedback", label: "Async feedback and recovery" },
  { id: "forms-progressive-details", label: "Forms and progressive details" },
  { id: "status-badges-meters-tables", label: "Status badges, meters, and tables" },
  { id: "provider-content-rich-text", label: "Provider content and rich text" }
] as const satisfies readonly UiRubricSharedSurface[];

type UiRubricSharedSurfaceId = (typeof uiRubricSharedSurfaces)[number]["id"];

const categoryEvidenceDefaults: Record<UiRubricCategoryId, CategoryEvidenceDefaults> = {
  "figma-runtime": {
    status: "manual-required",
    automatedEvidenceRefs: [
      "tests/app/figma-runtime-readiness.test.ts",
      "tests/app/figma-runtime-smoke.test.ts",
      "tests/app/figma-selected-node-codegen.test.ts",
      "tests/app/figma-import-preflight.test.ts",
      "tests/core/plugin-bridge.test.ts",
      "manifest.json",
      "scripts/figma-import-preflight.mjs"
    ],
    manualEvidenceRefs: [
      "docs/manual-figma-runtime-verification.md",
      "docs/figma-runtime-release-evidence.md"
    ],
    verificationCommands: ["pnpm test:runtime", "pnpm figma:preflight", "pnpm test:ui-rubric"]
  },
  accessibility: {
    status: "manual-required",
    automatedEvidenceRefs: [
      "tests/ui/ui-rubric-evidence.test.ts",
      "tests/ui/panels.test.tsx",
      "tests/ui/dynamic-accessibility.test.tsx",
      "tests/ui/workflow-shell.test.tsx",
      "tests/e2e/plugin-ui.e2e.ts",
      "tests/e2e/workflow-map.e2e.ts"
    ],
    manualEvidenceRefs: ["docs/designer-hci-knowledge-base.md", "docs/ui-ux-grading-rubric.md"],
    verificationCommands: ["pnpm test:ui-rubric", "pnpm test:e2e"]
  },
  "provider-sandbox": {
    status: "opt-in-live-required",
    automatedEvidenceRefs: [
      "tests/platform/provider-live-harness.test.ts",
      "tests/live-providers/sandbox.live.test.ts",
      "tests/live-providers/public-read.live.test.ts",
      "tests/settings-management/connection-diagnostics.test.ts",
      "tests/task-management/task-management-provider-writes.test.ts",
      "tests/task-management/rich-text-content.test.tsx",
      "tests/task-management/outbox-application.test.ts",
      "scripts/run-provider-live-tests.mjs"
    ],
    manualEvidenceRefs: ["docs/provider-live-testing.md", "docs/product-activation-pilot-success.md"],
    verificationCommands: [
      "pnpm test:providers",
      "pnpm test:provider-live:sandbox",
      "pnpm test:ui-rubric"
    ]
  },
  "visual-polish": {
    status: "manual-required",
    automatedEvidenceRefs: [
      "tests/ui/visual-state-regression.test.tsx",
      "tests/ui/designer-polish.test.tsx",
      "tests/ui/settings-progressive-disclosure.test.tsx",
      "tests/ui/codegen-progressive-disclosure.test.tsx",
      "tests/ui/async-action-guards.test.tsx",
      "tests/visual-qa/visual-qa.test.ts",
      "tests/visual-qa/overlay-interaction.test.ts",
      "tests/visual-qa/visual-baseline-approval.test.ts",
      "tests/e2e/workflow-map.e2e.ts",
      "playwright.config.ts"
    ],
    manualEvidenceRefs: ["docs/ui-ux-grading-rubric.md", "docs/workflows/workflow-audit-report.md"],
    verificationCommands: [
      "pnpm test:ui-rubric",
      "pnpm test:visual-regression",
      "pnpm test:e2e"
    ]
  },
  "workflow-comprehension": {
    status: "manual-required",
    automatedEvidenceRefs: [
      "tests/ui/workflow-map-ui-alignment.test.tsx",
      "tests/ui/workflow-shell.test.tsx",
      "tests/app/workflow-map.test.ts",
      "tests/app/workflow-audit-rubric.test.ts",
      "tests/docs/ui-ux-grading-rubric.test.ts",
      "tests/ui/panels.test.tsx",
      "tests/ui/designer-hci-implementation.test.tsx",
      "tests/e2e/workflow-map.e2e.ts"
    ],
    manualEvidenceRefs: [
      "docs/workflows/workflow-map.md",
      "docs/workflows/workflow-audit-report.md",
      "docs/product-activation-pilot-success.md"
    ],
    verificationCommands: ["pnpm test:ui-rubric", "pnpm test:e2e", "pnpm test:governance"]
  }
};

const sharedSurfaceAutomatedEvidenceRefs: Record<UiRubricSharedSurfaceId, readonly string[]> = {
  "app-shell": [
    "tests/ui/workflow-shell.test.tsx",
    "tests/ui/panels.test.tsx",
    "tests/e2e/plugin-ui.e2e.ts"
  ],
  "workflow-navigation": [
    "tests/ui/workflow-map-ui-alignment.test.tsx",
    "tests/e2e/workflow-map.e2e.ts",
    "tests/app/workflow-map.test.ts"
  ],
  "pending-sync-drawer": [
    "tests/task-management/outbox-application.test.ts",
    "tests/ui/workflow-shell.test.tsx",
    "tests/e2e/plugin-ui.e2e.ts"
  ],
  "async-feedback": ["tests/ui/async-action-guards.test.tsx", "tests/ui/panels.test.tsx"],
  "forms-progressive-details": [
    "tests/ui/settings-progressive-disclosure.test.tsx",
    "tests/ui/codegen-progressive-disclosure.test.tsx",
    "tests/ui/settings-workflow-configuration.test.tsx"
  ],
  "status-badges-meters-tables": [
    "tests/ui/visual-state-regression.test.tsx",
    "tests/ui/designer-polish.test.tsx",
    "tests/ui/panels.test.tsx"
  ],
  "provider-content-rich-text": [
    "tests/task-management/rich-text-content.test.tsx",
    "tests/e2e/security-dast.e2e.ts",
    "tests/ui/dynamic-accessibility.test.tsx"
  ]
};

export const uiRubricEvidenceManifest = [
  ...workflowMap.workflows.flatMap((workflow) => workflowSurfaceEntries(workflow)),
  ...uiRubricSharedSurfaces.flatMap((surface) =>
    surfaceEntries({
      automatedEvidenceRefs: sharedSurfaceAutomatedEvidenceRefs[surface.id],
      manualEvidenceRefs: ["docs/ui-ux-grading-rubric.md"],
      surfaceId: `shared:${surface.id}`,
      surfaceLabel: surface.label
    })
  )
] as const satisfies readonly UiRubricEvidenceEntry[];

function workflowSurfaceEntries(workflow: WorkflowDefinition): readonly UiRubricEvidenceEntry[] {
  return surfaceEntries({
    automatedEvidenceRefs: workflow.testEvidence,
    manualEvidenceRefs: ["docs/workflows/workflow-map.md"],
    surfaceId: `workflow:${workflow.id}`,
    surfaceLabel: workflow.panelLabel
  });
}

function surfaceEntries({
  automatedEvidenceRefs,
  manualEvidenceRefs,
  surfaceId,
  surfaceLabel
}: {
  readonly automatedEvidenceRefs: readonly string[];
  readonly manualEvidenceRefs: readonly string[];
  readonly surfaceId: string;
  readonly surfaceLabel: string;
}): readonly UiRubricEvidenceEntry[] {
  return uiRubricCategories.map((category) => {
    const evidenceDefaults = categoryEvidenceDefaults[category.id];

    return {
      acceptance: `${surfaceLabel}: ${category.acceptance}`,
      automatedEvidenceRefs: unique([
        ...automatedEvidenceRefs,
        ...evidenceDefaults.automatedEvidenceRefs
      ]),
      categoryId: category.id,
      manualEvidenceRefs: unique([...manualEvidenceRefs, ...evidenceDefaults.manualEvidenceRefs]),
      status: evidenceDefaults.status,
      surfaceId,
      targetScore: 5,
      verificationCommands: evidenceDefaults.verificationCommands
    };
  });
}

function unique(values: readonly string[]): readonly string[] {
  return [...new Set(values)];
}
