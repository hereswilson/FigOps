export interface FeatureEvidenceReference {
  readonly path: string;
  readonly terms: readonly string[];
}

const featureEvidence = (
  path: string,
  terms: readonly string[]
): readonly FeatureEvidenceReference[] => [{ path, terms }];

const codegenFeatureTest = (terms: readonly string[]) =>
  featureEvidence("tests/code-generation/competitive-handoff-features.test.ts", terms);

const uiProductizationTest = (terms: readonly string[]) =>
  featureEvidence("tests/ui/competitive-productization.test.tsx", terms);

export const productizedFeatureEvidence: Readonly<
  Record<string, readonly FeatureEvidenceReference[]>
> = {
  "design-token-extraction": [
    ...featureEvidence("tests/code-generation/code-generation.test.ts", [
      "uses AST token references for Style Dictionary output",
      "boundVariables"
    ]),
    ...featureEvidence("docs/plan-checklist.md", ["Figma variables and bound-variable extraction"])
  ],
  "style-dictionary-token-output": [
    ...featureEvidence("tests/code-generation/code-generation.test.ts", [
      "uses AST token references for Style Dictionary output"
    ]),
    ...featureEvidence("docs/plan-checklist.md", ["Style Dictionary token output"])
  ],
  "token-set-management": [
    ...codegenFeatureTest(["buildTokenSetSummary"]),
    ...featureEvidence("docs/plan-checklist.md", ["local token-set"])
  ],
  "theme-matrix": [
    ...codegenFeatureTest(["buildThemeModeCoverage"]),
    ...featureEvidence("docs/plan-checklist.md", ["theme/mode coverage"])
  ],
  "token-inspector": [
    ...codegenFeatureTest(["inspectDesignTokens"]),
    ...uiProductizationTest(["Token Inspector"])
  ],
  "token-remapping": [
    ...codegenFeatureTest(["buildTokenRemapIntent"]),
    ...featureEvidence("docs/plan-checklist.md", ["reviewed token-remap intent workflow"])
  ],
  "living-token-documentation": featureEvidence(
    "tests/provider-contracts/documentation-feature-payloads.test.ts",
    ["buildLivingTokenDocumentation", "renders living handoff and token documentation"]
  ),
  "token-sync-review": codegenFeatureTest(["buildTokenSyncReview", "publish-token-sync-review"]),
  "branch-and-pr-token-workflow": codegenFeatureTest(["branch", "pullRequestId"]),
  "style-dictionary-transform-pipeline": codegenFeatureTest([
    "buildTokenDeliveryProfile",
    "styleDictionary"
  ]),
  "selection-code-snippets": featureEvidence("tests/code-generation/code-generation.test.ts", [
    "generates React JSX snippets offline"
  ]),
  "framework-and-style-targets": featureEvidence("tests/code-generation/code-generation.test.ts", [
    "generates %s snippets through the compiler factory"
  ]),
  "ui-library-code-targets": codegenFeatureTest(["MUI", "mui"]),
  "responsive-readiness": codegenFeatureTest(["scoreDesignReadiness", "breakpoints"]),
  "breakpoint-frame-mapping": featureEvidence(
    "tests/implementation-intake/component-map-workbench.test.ts",
    ["groupBreakpointFrames", "mobile, tablet, desktop, and wide"]
  ),
  "multi-screen-import-envelope": uiProductizationTest(["Multi-screen handoff"]),
  "component-map-and-matching": featureEvidence(
    "tests/implementation-intake/component-map-workbench.test.ts",
    ["buildComponentMapWorkbench", "confidence"]
  ),
  "implementation-comparison": featureEvidence(
    "tests/implementation-intake/implementation-intake.test.ts",
    ["compares implementation components to design AST", "stable difference IDs"]
  ),
  "code-package-export": codegenFeatureTest(["buildArtifactBundle", "handoff-metadata"]),
  "code-connect-component-contracts": codegenFeatureTest([
    "buildComponentContract",
    "sourceEvidence"
  ]),
  "component-playground-variants": featureEvidence(
    "tests/implementation-intake/component-map-workbench.test.ts",
    ["buildComponentPlayground", "storybookLinks"]
  ),
  "handoff-lifecycle-status": featureEvidence("tests/task-management/handoff-lifecycle.test.ts", [
    "createHandoffLifecycleEvent",
    "providerStatusLabel"
  ]),
  "design-change-version-compare": featureEvidence(
    "tests/task-management/handoff-lifecycle.test.ts",
    ["compareDesignToHandoffBaseline", "changes since the last reviewed handoff"]
  ),
  "team-code-instructions": codegenFeatureTest(["buildGenerationProfile", "accessibility"]),
  "layer-tagging-interaction-readiness": codegenFeatureTest([
    "interactionTags",
    "taggedInteractiveNodes"
  ]),
  "storybook-live-implementation-preview": uiProductizationTest([
    "Storybook implementation preview",
    "sandbox"
  ]),
  "storybook-figma-variant-linking": featureEvidence(
    "tests/implementation-intake/component-map-workbench.test.ts",
    ["attachStorybookVariantLinks", "args"]
  ),
  "visual-qa-baseline-approval": featureEvidence(
    "tests/visual-qa/visual-baseline-approval.test.ts",
    ["decideVisualBaselineApproval", "handoffHistoryCorrelationId"]
  ),
  "token-delivery-pipeline-profiles": codegenFeatureTest([
    "buildTokenDeliveryProfile",
    "docsTarget"
  ]),
  "design-system-doc-status-and-releases": featureEvidence(
    "tests/provider-contracts/documentation-feature-payloads.test.ts",
    ["buildDesignSystemReleaseDocumentation", "Component Status"]
  ),
  "hybrid-provider-handoff": featureEvidence("tests/task-management/development-feed.test.ts", [
    "merges source-control metadata into a tracked item",
    "pullRequests"
  ]),
  "provider-health-and-outbox": featureEvidence(
    "tests/settings-management/provider-health.test.ts",
    ["buildProviderHealthSnapshot", "degradedCapabilities"]
  ),
  "visual-qa-feedback-loop": [
    ...featureEvidence("tests/visual-qa/visual-qa.test.ts", ["VisualBaselineApprovalDecided"]),
    ...featureEvidence("tests/ui/competitive-productization.test.tsx", ["Visual baseline approvals"])
  ],
  "local-audit-and-handoff-history": [
    ...featureEvidence("tests/task-management/local-audit-timeline.test.ts", [
      "file-scoped audit events",
      "redacted"
    ]),
    ...featureEvidence("tests/task-management/handoff-history.test.ts", [
      "document-scoped handoff history"
    ])
  ],
  "provider-catalog-and-drift-checks": [
    ...featureEvidence("tests/platform/provider-api-contract-inventory.test.ts", [
      "classifies every cataloged provider"
    ]),
    ...featureEvidence("tests/platform/provider-drift-checks.test.ts", [
      "provider drift checks"
    ])
  ]
} as const;

export const evidenceSummary = (
  references: readonly FeatureEvidenceReference[] | undefined
): string =>
  (references ?? [])
    .map((reference) => `${reference.path} (${reference.terms.join(" | ")})`)
    .join("; ");
