import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const workspaceRoot = process.cwd();
const fileTextCache = new Map<string, string>();
const fileListCache = new Map<string, string[]>();

type TestObligationLane =
  | "accessibility"
  | "application"
  | "composition"
  | "contract"
  | "domain"
  | "integration"
  | "performance"
  | "resilience"
  | "runtime"
  | "security"
  | "ui";

interface SourceTestObligation {
  readonly lanes: readonly TestObligationLane[];
  readonly testPaths: readonly string[];
}

const indirectSourceTestObligations = {
  "src/app/composition/DesignComparisonHistory.ts": {
    lanes: ["composition", "integration", "resilience", "runtime"],
    testPaths: [
      "tests/app/design-comparison-history.test.ts",
      "tests/integration/implementation-composition-history.integration.test.ts"
    ]
  },
  "src/app/composition/taskProviders/CoreProviderBundles.ts": {
    lanes: ["composition", "integration"],
    testPaths: ["tests/app/composition.test.ts", "tests/app/mediator-setup.test.ts"]
  },
  "src/app/composition/taskProviders/GridWorkspaceProviderBundles.ts": {
    lanes: ["composition", "integration"],
    testPaths: ["tests/app/composition.test.ts", "tests/provider-contracts/grid-provider-contract.test.ts"]
  },
  "src/app/composition/taskProviders/ProductPlanningProviderBundles.ts": {
    lanes: ["composition", "integration"],
    testPaths: [
      "tests/app/composition.test.ts",
      "tests/provider-contracts/product-planning-provider-contract.test.ts"
    ]
  },
  "src/app/composition/taskProviders/SourceHostedProviderBundles.ts": {
    lanes: ["composition", "integration"],
    testPaths: ["tests/app/composition.test.ts", "tests/app/mediator-setup.test.ts"]
  },
  "src/app/composition/taskProviders/TaskProviderBundle.ts": {
    lanes: ["composition", "contract", "integration"],
    testPaths: ["tests/app/composition.test.ts"]
  },
  "src/app/composition/taskProviders/TaskToolProviderBundles.ts": {
    lanes: ["composition", "integration"],
    testPaths: [
      "tests/app/composition.test.ts",
      "tests/provider-contracts/lightweight-project-provider-contract.test.ts"
    ]
  },
  "src/app/composition/taskProviders/UnsupportedProviderBundles.ts": {
    lanes: ["composition", "contract", "integration"],
    testPaths: ["tests/app/composition.test.ts", "tests/provider-adapters/provider-rollout.test.ts"]
  },
  "src/app/localSyncReadModel.ts": {
    lanes: ["application", "resilience", "ui"],
    testPaths: ["tests/app/local-sync-read-model.test.ts", "tests/ui/panels.test.tsx"]
  },
  "src/app/PluginUiRuntimeMessages.ts": {
    lanes: ["contract", "runtime"],
    testPaths: ["tests/app/figma-runtime-smoke.test.ts", "tests/ui/workflow-shell.test.tsx"]
  },
  "src/app/WorkflowShell.tsx": {
    lanes: ["ui"],
    testPaths: ["tests/ui/workflow-shell.test.tsx", "tests/ui/visual-state-regression.test.tsx"]
  },
  "src/app/WorkflowHomePanel.tsx": {
    lanes: ["accessibility", "ui"],
    testPaths: ["tests/ui/workflow-shell.test.tsx", "tests/ui/tanstack-surface-usage.test.ts"]
  },
  "src/app/WorkflowNavigation.ts": {
    lanes: ["ui"],
    testPaths: ["tests/ui/workflow-shell.test.tsx"]
  },
  "src/app/workflows/WorkflowAudit.ts": {
    lanes: ["application", "resilience", "ui"],
    testPaths: ["tests/app/workflow-map.test.ts", "tests/ui/workflow-map-ui-alignment.test.tsx"]
  },
  "src/app/workflows/WorkflowAuditReport.ts": {
    lanes: ["contract", "resilience"],
    testPaths: ["tests/app/workflow-audit-rubric.test.ts", "tests/docs/workflow-audit-method.test.ts"]
  },
  "src/app/workflows/WorkflowAuditRubric.ts": {
    lanes: ["contract", "resilience"],
    testPaths: ["tests/app/workflow-audit-rubric.test.ts"]
  },
  "src/app/WorkflowShellControls.tsx": {
    lanes: ["accessibility", "ui"],
    testPaths: ["tests/ui/workflow-shell.test.tsx"]
  },
  "src/app/WorkflowStepper.tsx": {
    lanes: ["ui"],
    testPaths: ["tests/ui/workflow-shell.test.tsx"]
  },
  "src/app/useOutboxReadModel.ts": {
    lanes: ["application", "resilience"],
    testPaths: ["tests/ui/workflow-shell.test.tsx", "tests/ui/tanstack-surface-usage.test.ts"]
  },
  "src/vite-env.d.ts": {
    lanes: ["runtime"],
    testPaths: ["tests/app/figma-runtime-readiness.test.ts"]
  },
  "src/app/plugin-bridge-validation/BridgeValidationShared.ts": {
    lanes: ["runtime", "security"],
    testPaths: ["tests/app/plugin-bridge-validation.test.ts"]
  },
  "src/app/plugin-bridge-validation/CodegenBridgeValidators.ts": {
    lanes: ["runtime", "security"],
    testPaths: ["tests/app/plugin-bridge-validation.test.ts"]
  },
  "src/app/plugin-bridge-validation/ImplementationIntakeBridgeValidators.ts": {
    lanes: ["runtime", "security"],
    testPaths: ["tests/app/plugin-bridge-validation.test.ts"]
  },
  "src/app/plugin-bridge-validation/SettingsBridgeValidators.ts": {
    lanes: ["runtime", "security"],
    testPaths: ["tests/app/plugin-bridge-validation.test.ts"]
  },
  "src/app/plugin-bridge-validation/TaskBridgeValidators.ts": {
    lanes: ["runtime", "security"],
    testPaths: ["tests/app/plugin-bridge-validation.test.ts"]
  },
  "src/app/plugin-bridge-validation/VisualQaBridgeValidators.ts": {
    lanes: ["runtime", "security"],
    testPaths: ["tests/app/plugin-bridge-validation.test.ts"]
  },
  "src/app/plugin-bridge-validation/UiPreferencesBridgeValidators.ts": {
    lanes: ["runtime", "security"],
    testPaths: ["tests/app/plugin-bridge-validation.test.ts"]
  },
  "src/app/pluginRuntime.ts": {
    lanes: ["runtime"],
    testPaths: ["tests/app/figma-runtime-smoke.test.ts"]
  },
  "src/core/plugin-bridge/BridgeMessageValidation.ts": {
    lanes: ["runtime", "security"],
    testPaths: ["tests/app/plugin-bridge-validation.test.ts", "tests/core/plugin-bridge.test.ts"]
  },
  "src/core/types/ReadonlyApiDto.ts": {
    lanes: ["contract"],
    testPaths: ["tests/architecture/typesafe-tooling.test.ts", "tests/core/effect-http.test.ts"]
  },
  "src/core/implementation/ImplementationAst.ts": {
    lanes: ["contract", "performance"],
    testPaths: [
      "tests/architecture/public-api-contracts.test.ts",
      "tests/performance/hot-path-performance.test.tsx"
    ]
  },
  "src/core/platform/PlatformSetupGuide.ts": {
    lanes: ["contract"],
    testPaths: ["tests/platform/provider-api-samples.test.ts", "tests/platform/integration-depth.test.ts"]
  },
  "src/core/platform/BackendDeepNativeCapabilities.ts": {
    lanes: ["contract"],
    testPaths: [
      "tests/docs/backend-boundary-capability-matrix.test.ts",
      "tests/provider-adapters/backend-deep-native-rollout.test.ts"
    ]
  },
  "src/core/platform/ProviderProfile.ts": {
    lanes: ["contract"],
    testPaths: ["tests/platform/provider-api-samples.test.ts", "tests/platform/integration-depth.test.ts"]
  },
  "src/core/storage/NamespacedStorageProvider.ts": {
    lanes: ["integration", "resilience"],
    testPaths: ["tests/core/cache.test.ts", "tests/task-management/last-known-cache.test.ts"]
  },
  "src/modules/code-generation/Application/CodegenHandlers.ts": {
    lanes: ["application", "performance"],
    testPaths: ["tests/code-generation/design-model-application.test.ts", "tests/performance/layer-performance.test.ts"]
  },
  "src/modules/code-generation/Application/HandoffPreparationHandlers.ts": {
    lanes: ["application", "integration", "ui"],
    testPaths: ["tests/app/mediator-setup.test.ts", "tests/ui/competitive-productization.test.tsx"]
  },
  "src/modules/code-generation/Application/BuildDesignAstUseCase.ts": {
    lanes: ["application", "performance"],
    testPaths: ["tests/code-generation/design-model-application.test.ts", "tests/performance/layer-performance.test.ts"]
  },
  "src/modules/code-generation/Domain/CodegenTypes.ts": {
    lanes: ["domain", "contract"],
    testPaths: ["tests/code-generation/code-generation.test.ts", "tests/app/figma-runtime-readiness.test.ts"]
  },
  "src/modules/code-generation/Infrastructure/compilerHelpers.ts": {
    lanes: ["integration", "performance"],
    testPaths: ["tests/code-generation/code-generation.test.ts", "tests/performance/hot-path-performance.test.tsx"]
  },
  "src/modules/code-generation/Infrastructure/ExpandedTargetCompilers.ts": {
    lanes: ["integration", "performance"],
    testPaths: ["tests/code-generation/code-generation.test.ts", "tests/performance/hot-path-performance.test.tsx"]
  },
  "src/modules/code-generation/Infrastructure/FigmaCodegenSelectionProvider.ts": {
    lanes: ["integration", "runtime"],
    testPaths: ["tests/app/figma-runtime-smoke.test.ts", "tests/app/figma-runtime-readiness.test.ts"]
  },
  "src/modules/code-generation/Infrastructure/FigmaSelectionSnapshotAstAdapter.ts": {
    lanes: ["integration", "runtime", "performance"],
    testPaths: ["tests/code-generation/design-ast.test.ts", "tests/performance/layer-performance.test.ts"]
  },
  "src/modules/code-generation/Infrastructure/InMemoryCodegenSelectionProvider.ts": {
    lanes: ["integration", "runtime"],
    testPaths: ["tests/app/mediator-setup.test.ts", "tests/performance/layer-performance.test.ts"]
  },
  "src/modules/code-generation/Infrastructure/RazorCompilers.ts": {
    lanes: ["integration", "performance"],
    testPaths: ["tests/code-generation/code-generation.test.ts", "tests/performance/hot-path-performance.test.tsx"]
  },
  "src/modules/code-generation/Infrastructure/ReactJsxCompiler.ts": {
    lanes: ["integration", "performance"],
    testPaths: ["tests/code-generation/code-generation.test.ts", "tests/performance/hot-path-performance.test.tsx"]
  },
  "src/modules/code-generation/Infrastructure/SettingsBackedComponentMapProvider.ts": {
    lanes: ["integration", "application", "performance"],
    testPaths: [
      "tests/code-generation/design-model-application.test.ts",
      "tests/settings-management/settings.test.ts",
      "tests/performance/layer-performance.test.ts"
    ]
  },
  "src/modules/code-generation/Infrastructure/VueCompiler.ts": {
    lanes: ["integration", "performance"],
    testPaths: ["tests/code-generation/code-generation.test.ts", "tests/performance/hot-path-performance.test.tsx"]
  },
  "src/modules/documentation-management/Infrastructure/StaticDocumentationProviderRegistry.ts": {
    lanes: ["contract", "integration"],
    testPaths: [
      "tests/app/documentation-provider-registry.test.ts",
      "tests/provider-contracts/documentation-provider-contract.test.ts"
    ]
  },
  "src/modules/documentation-management/Domain/DocumentationPorts.ts": {
    lanes: ["domain", "contract"],
    testPaths: ["tests/provider-contracts/documentation-provider-contract.test.ts"]
  },
  "src/modules/implementation-intake/Application/ImplementationIntakeHandlers.ts": {
    lanes: ["application", "performance"],
    testPaths: [
      "tests/implementation-intake/implementation-intake.test.ts",
      "tests/performance/workflow-performance.test.ts"
    ]
  },
  "src/modules/implementation-intake/Application/ComponentWorkbenchHandlers.ts": {
    lanes: ["application", "integration", "ui"],
    testPaths: ["tests/app/mediator-setup.test.ts", "tests/ui/competitive-productization.test.tsx"]
  },
  "src/modules/implementation-intake/Application/SaveDesignComparisonBaselineHandler.ts": {
    lanes: ["application", "integration"],
    testPaths: ["tests/integration/implementation-composition-history.integration.test.ts"]
  },
  "src/modules/implementation-intake/Domain/DesignComparisonHistory.ts": {
    lanes: ["domain", "contract", "resilience"],
    testPaths: [
      "tests/app/design-comparison-history.test.ts",
      "tests/implementation-intake/design-comparison-history.test.ts",
      "tests/integration/implementation-composition-history.integration.test.ts"
    ]
  },
  "src/modules/implementation-intake/Infrastructure/StorageBackedImplementationApprovalIntentRepository.ts": {
    lanes: ["integration", "resilience", "security"],
    testPaths: [
      "tests/integration/approval-storage-safety.integration.test.ts",
      "tests/integration/qa-approval-persistence.integration.test.ts"
    ]
  },
  "src/modules/implementation-intake/Infrastructure/StorageBackedDesignComparisonHistory.ts": {
    lanes: ["integration", "resilience", "security"],
    testPaths: ["tests/app/design-comparison-history.test.ts", "tests/integration/implementation-composition-history.integration.test.ts"]
  },
  "src/modules/implementation-intake/Domain/ImplementationAst.ts": {
    lanes: ["domain", "performance"],
    testPaths: [
      "tests/implementation-intake/implementation-intake.test.ts",
      "tests/performance/hot-path-performance.test.tsx"
    ]
  },
  "src/modules/implementation-intake/Infrastructure/ComponentSourceParsing.ts": {
    lanes: ["integration", "security"],
    testPaths: ["tests/implementation-intake/implementation-intake.test.ts", "tests/app/plugin-bridge-validation.test.ts"]
  },
  "src/modules/implementation-intake/Infrastructure/FrameworkImplementationParsers.ts": {
    lanes: ["integration", "performance"],
    testPaths: [
      "tests/implementation-intake/implementation-intake.test.ts",
      "tests/performance/hot-path-performance.test.tsx"
    ]
  },
  "src/modules/settings-management/Infrastructure/AuthProviders.ts": {
    lanes: ["integration", "security"],
    testPaths: ["tests/settings-management/settings.test.ts", "tests/settings-management/connection-diagnostics.test.ts"]
  },
  "src/modules/settings-management/Application/SettingsHandlers.ts": {
    lanes: ["application", "security", "resilience"],
    testPaths: ["tests/settings-management/settings.test.ts", "tests/settings-management/cqrs-read-model.test.ts"]
  },
  "src/modules/settings-management/Application/SettingsReadModel.ts": {
    lanes: ["application", "ui", "resilience"],
    testPaths: [
      "tests/settings-management/cqrs-read-model.test.ts",
      "tests/settings-management/settings-panel-model.test.ts"
    ]
  },
  "src/modules/settings-management/Domain/ComponentMapFactory.ts": {
    lanes: ["domain"],
    testPaths: ["tests/settings-management/domain-value-objects.test.ts", "tests/settings-management/settings.test.ts"]
  },
  "src/core/security/RichTextSanitizer.ts": {
    lanes: ["security", "contract"],
    testPaths: [
      "tests/security/owasp-hardening.test.ts",
      "tests/task-management/rich-text-content.test.tsx",
      "tests/architecture/core-boundary-map.test.ts"
    ]
  },
  "src/modules/settings-management/Infrastructure/ClientStorageSettingsRepository.ts": {
    lanes: ["integration", "resilience", "runtime"],
    testPaths: ["tests/settings-management/settings.test.ts"]
  },
  "src/modules/settings-management/Infrastructure/FigmaClientStorageProvider.ts": {
    lanes: ["integration", "resilience", "runtime"],
    testPaths: ["tests/settings-management/settings.test.ts", "tests/app/figma-runtime-readiness.test.ts"]
  },
  "src/modules/settings-management/UI/SettingsPanelModel.ts": {
    lanes: ["ui", "accessibility"],
    testPaths: ["tests/settings-management/settings-panel-model.test.ts", "tests/ui/panels.test.tsx"]
  },
  "src/modules/settings-management/UI/SettingsSetupWizardModel.ts": {
    lanes: ["ui"],
    testPaths: [
      "tests/settings-management/settings-setup-wizard-model.test.ts",
      "tests/ui/settings-progressive-disclosure.test.tsx"
    ]
  },
  "src/modules/settings-management/Domain/DegradedCapability.ts": {
    lanes: ["domain", "resilience", "ui"],
    testPaths: ["tests/settings-management/provider-health.test.ts", "tests/ui/panels.test.tsx"]
  },
  "src/modules/task-management/Application/TaskReadModel.ts": {
    lanes: ["application", "ui", "performance"],
    testPaths: [
      "tests/task-management/cqrs-read-model.test.ts",
      "tests/ui/panels.test.tsx",
      "tests/performance/hot-path-performance.test.tsx"
    ]
  },
  "src/modules/task-management/Domain/TaskIdentifiers.ts": {
    lanes: ["domain"],
    testPaths: ["tests/task-management/domain-value-objects.test.ts"]
  },
  "src/modules/task-management/Domain/TaskPorts.ts": {
    lanes: ["domain", "contract", "application", "integration"],
    testPaths: [
      "tests/task-management/task-management-core.test.ts",
      "tests/task-management/outbox-application.test.ts"
    ]
  },
  "src/modules/task-management/Application/TaskHandlers.ts": {
    lanes: ["application", "integration", "performance"],
    testPaths: [
      "tests/task-management/task-management-core.test.ts",
      "tests/task-management/cqrs-read-model.test.ts",
      "tests/performance/layer-performance.test.ts"
    ]
  },
  "src/modules/task-management/Domain/sanitizeRichText.ts": {
    lanes: ["domain", "security", "performance"],
    testPaths: [
      "tests/task-management/rich-text-content.test.tsx",
      "tests/security/owasp-hardening.test.ts",
      "tests/performance/layer-performance.test.ts"
    ]
  },
  "src/modules/task-management/Infrastructure/FigmaCanvasAdapters.ts": {
    lanes: ["integration", "runtime"],
    testPaths: [
      "tests/task-management/task-management-figma-canvas.test.ts",
      "tests/app/figma-runtime-smoke.test.ts"
    ]
  },
  "src/modules/task-management/Infrastructure/FigmaVersionHistoryProvider.ts": {
    lanes: ["integration", "resilience", "runtime"],
    testPaths: [
      "tests/task-management/task-management-provider-writes.test.ts",
      "tests/performance/layer-performance.test.ts"
    ]
  },
  "src/modules/task-management/Infrastructure/LinearGraphQlDocuments.ts": {
    lanes: ["integration", "contract"],
    testPaths: ["tests/architecture/typesafe-tooling.test.ts", "tests/provider-contracts/effect-linear-graphql.test.ts"]
  },
  "src/modules/task-management/Infrastructure/ProviderGraphQlDocuments.ts": {
    lanes: ["integration", "contract"],
    testPaths: ["tests/architecture/typesafe-tooling.test.ts", "tests/provider-contracts/effect-provider-adapters.test.ts"]
  },
  "src/modules/task-management/Infrastructure/ProviderContentTrust.ts": {
    lanes: ["integration", "security"],
    testPaths: [
      "tests/provider-contracts/provider-content-trust-rollout.test.ts",
      "tests/provider-contracts/effect-linear-graphql.test.ts"
    ]
  },
  "src/modules/task-management/Infrastructure/GridProviderConnections.ts": {
    lanes: ["integration"],
    testPaths: ["tests/provider-contracts/grid-provider-contract.test.ts"]
  },
  "src/modules/task-management/Infrastructure/GridProviderMapping.ts": {
    lanes: ["integration"],
    testPaths: ["tests/provider-contracts/grid-provider-contract.test.ts"]
  },
  "src/modules/task-management/Infrastructure/GridProviderRequests.ts": {
    lanes: ["integration"],
    testPaths: ["tests/provider-contracts/grid-provider-contract.test.ts"]
  },
  "src/modules/task-management/Infrastructure/GridProviderSchemas.ts": {
    lanes: ["integration"],
    testPaths: ["tests/provider-contracts/grid-provider-contract.test.ts"]
  },
  "src/modules/task-management/Infrastructure/GridProviderTypes.ts": {
    lanes: ["integration"],
    testPaths: ["tests/provider-contracts/grid-provider-contract.test.ts"]
  },
  "src/modules/task-management/Infrastructure/GridProviderUtilities.ts": {
    lanes: ["integration"],
    testPaths: ["tests/provider-contracts/grid-provider-contract.test.ts"]
  },
  "src/modules/task-management/Infrastructure/LightweightProjectProviderConnections.ts": {
    lanes: ["integration"],
    testPaths: ["tests/provider-contracts/lightweight-project-provider-contract.test.ts"]
  },
  "src/modules/task-management/Infrastructure/LightweightProjectProviderMapping.ts": {
    lanes: ["integration"],
    testPaths: ["tests/provider-contracts/lightweight-project-provider-contract.test.ts"]
  },
  "src/modules/task-management/Infrastructure/LightweightProjectProviderSchemas.ts": {
    lanes: ["integration"],
    testPaths: ["tests/provider-contracts/lightweight-project-provider-contract.test.ts"]
  },
  "src/modules/task-management/Infrastructure/LightweightProjectProviderTypes.ts": {
    lanes: ["integration"],
    testPaths: ["tests/provider-contracts/lightweight-project-provider-contract.test.ts"]
  },
  "src/modules/task-management/Infrastructure/ProductPlanningProviderConnections.ts": {
    lanes: ["integration"],
    testPaths: ["tests/provider-contracts/product-planning-provider-contract.test.ts"]
  },
  "src/modules/task-management/Infrastructure/ProductPlanningProviderMapping.ts": {
    lanes: ["integration"],
    testPaths: ["tests/provider-contracts/product-planning-provider-contract.test.ts"]
  },
  "src/modules/task-management/Infrastructure/ProductPlanningProviderRequests.ts": {
    lanes: ["integration"],
    testPaths: ["tests/provider-contracts/product-planning-provider-contract.test.ts"]
  },
  "src/modules/task-management/Infrastructure/ProductPlanningProviderSchemas.ts": {
    lanes: ["integration"],
    testPaths: ["tests/provider-contracts/product-planning-provider-contract.test.ts"]
  },
  "src/modules/task-management/Infrastructure/ProductPlanningProviderTypes.ts": {
    lanes: ["integration"],
    testPaths: ["tests/provider-contracts/product-planning-provider-contract.test.ts"]
  },
  "src/modules/task-management/Infrastructure/SourceHostedIssueProviderConnections.ts": {
    lanes: ["integration"],
    testPaths: ["tests/provider-contracts/source-hosted-provider-security.test.ts"]
  },
  "src/modules/task-management/Infrastructure/SourceHostedIssueProviderMapping.ts": {
    lanes: ["integration"],
    testPaths: ["tests/provider-contracts/source-hosted-provider-security.test.ts"]
  },
  "src/modules/task-management/Infrastructure/SourceHostedIssueProviderSchemas.ts": {
    lanes: ["integration"],
    testPaths: ["tests/provider-contracts/source-hosted-provider-security.test.ts"]
  },
  "src/modules/task-management/Infrastructure/SourceHostedIssueProviderTypes.ts": {
    lanes: ["integration"],
    testPaths: ["tests/provider-contracts/source-hosted-provider-security.test.ts"]
  },
  "src/modules/task-management/Infrastructure/TaskToolsProviderConnections.ts": {
    lanes: ["integration"],
    testPaths: ["tests/task-management/task-management-issue-trackers.test.ts"]
  },
  "src/modules/task-management/Infrastructure/TaskToolsProviderMapping.ts": {
    lanes: ["integration"],
    testPaths: ["tests/task-management/task-management-issue-trackers.test.ts"]
  },
  "src/modules/task-management/Infrastructure/TaskToolsProviderSchemas.ts": {
    lanes: ["integration"],
    testPaths: ["tests/task-management/task-management-issue-trackers.test.ts"]
  },
  "src/modules/task-management/Infrastructure/TaskToolsProviderTypes.ts": {
    lanes: ["integration"],
    testPaths: ["tests/task-management/task-management-issue-trackers.test.ts"]
  },
  "src/modules/task-management/Infrastructure/TaskToolsProviderUtilities.ts": {
    lanes: ["integration"],
    testPaths: ["tests/task-management/task-management-issue-trackers.test.ts"]
  },
  "src/modules/task-management/Infrastructure/StaleWhileRevalidateTaskDataReaders.ts": {
    lanes: ["integration", "resilience", "performance"],
    testPaths: [
      "tests/task-management/stale-while-revalidate-readers.test.ts",
      "tests/performance/layer-performance.test.ts"
    ]
  },
  "src/modules/task-management/Infrastructure/TaskToolsGraphQlDocuments.ts": {
    lanes: ["integration", "contract"],
    testPaths: ["tests/architecture/typesafe-tooling.test.ts", "tests/provider-contracts/effect-provider-adapters.test.ts"]
  },
  "src/modules/task-management/Infrastructure/ZenhubGraphQlDocuments.ts": {
    lanes: ["integration", "contract"],
    testPaths: ["tests/architecture/typesafe-tooling.test.ts", "tests/provider-contracts/zenhub-provider-contract.test.ts"]
  },
  "src/modules/task-management/Infrastructure/TaskDevResources.ts": {
    lanes: ["integration", "runtime"],
    testPaths: [
      "tests/task-management/task-management-figma-canvas.test.ts",
      "tests/task-management/handoff-history.test.ts"
    ]
  },
  "src/modules/task-management/Infrastructure/UnsupportedPlatformAdapters.ts": {
    lanes: ["contract", "integration"],
    testPaths: ["tests/provider-adapters/provider-rollout.test.ts", "tests/app/composition.test.ts"]
  },
  "src/modules/settings-management/UI/SettingsPanelDiagnosticsSections.tsx": {
    lanes: ["ui", "accessibility", "security"],
    testPaths: [
      "tests/ui/panels.test.tsx",
      "tests/ui/designer-hci-implementation.test.tsx",
      "tests/provider-contracts/provider-content-trust-rollout.test.ts"
    ]
  },
  "src/modules/settings-management/UI/SettingsPanelFormSections.tsx": {
    lanes: ["ui", "accessibility"],
    testPaths: ["tests/ui/panels.test.tsx", "tests/ui/settings-workflow-configuration.test.tsx"]
  },
  "src/modules/settings-management/UI/SettingsPanelTypes.ts": {
    lanes: ["ui", "accessibility"],
    testPaths: ["tests/ui/panels.test.tsx", "tests/ui/settings-workflow-configuration.test.tsx"]
  },
  "src/modules/task-management/UI/TaskPanelView.tsx": {
    lanes: ["ui", "accessibility"],
    testPaths: ["tests/ui/panels.test.tsx", "tests/ui/task-panel-doctrine-pass.test.tsx"]
  },
  "src/modules/task-management/UI/TaskPanelTypes.ts": {
    lanes: ["ui", "accessibility"],
    testPaths: ["tests/ui/panels.test.tsx", "tests/ui/task-panel-doctrine-pass.test.tsx"]
  },
  "src/modules/visual-qa/Application/VisualQaHandlers.ts": {
    lanes: ["application"],
    testPaths: ["tests/visual-qa/visual-qa.test.ts", "tests/app/mediator-setup.test.ts"]
  },
  "src/modules/visual-qa/Application/VisualBaselineHandlers.ts": {
    lanes: ["application", "integration", "ui"],
    testPaths: ["tests/app/mediator-setup.test.ts", "tests/ui/competitive-productization.test.tsx"]
  },
  "src/modules/visual-qa/Infrastructure/StorageBackedVisualBaselineApprovalRepository.ts": {
    lanes: ["integration", "resilience", "security"],
    testPaths: [
      "tests/integration/approval-storage-safety.integration.test.ts",
      "tests/integration/qa-approval-persistence.integration.test.ts"
    ]
  },
  "src/modules/visual-qa/Domain/VisualDiff.ts": {
    lanes: ["domain", "performance"],
    testPaths: ["tests/visual-qa/visual-qa.test.ts", "tests/performance/layer-performance.test.ts"]
  },
  "src/modules/visual-qa/Domain/VisualQaTypes.ts": {
    lanes: ["domain", "contract"],
    testPaths: ["tests/visual-qa/domain-value-objects.test.ts", "tests/visual-qa/visual-qa.test.ts"]
  },
  "src/app/SandboxTaskProviderRegistrySetup.ts": {
    lanes: ["integration"],
    testPaths: ["tests/app/composition.test.ts", "tests/provider-adapters/provider-rollout.test.ts"]
  }
} as const satisfies Record<string, SourceTestObligation>;

describe("source test obligations", () => {
  it("turns red when new production source files lack test evidence", () => {
    const testCorpus = nonMetaTestFiles().map(readWorkspaceFile).join("\n");
    const productionFiles = productionSourceFiles();
    const ungovernedSources = productionFiles.filter(
      (sourceFile) =>
        !isDirectlyNamedInTests(sourceFile, testCorpus) &&
        !(sourceFile in indirectSourceTestObligations)
    );

    expect(ungovernedSources).toEqual([]);
  });

  it("keeps indirect source obligations tied to real non-meta tests and typed lanes", () => {
    const productionFiles = new Set(productionSourceFiles());
    const staleObligations = Object.keys(indirectSourceTestObligations).filter(
      (sourceFile) => !productionFiles.has(sourceFile)
    );

    expect(staleObligations).toEqual([]);

    Object.entries(indirectSourceTestObligations).forEach(([sourceFile, obligation]) => {
      expect(obligation.lanes.length, `${sourceFile} needs at least one test lane`).toBeGreaterThan(
        0
      );
      expect(
        obligation.testPaths.length,
        `${sourceFile} needs at least one concrete test path`
      ).toBeGreaterThan(0);

      obligation.testPaths.forEach((testPath) => {
        expect(testPath.startsWith("tests/meta/"), `${sourceFile} cannot cite meta tests`).toBe(
          false
        );
        expect(pathExists(testPath), `${sourceFile} cites missing test ${testPath}`).toBe(true);
      });
    });
  });

  it("mirrors required test lanes from source architecture and role", () => {
    const nonMetaTests = nonMetaTestFiles();
    const requiredLaneGaps = productionSourceFiles().flatMap((sourceFile) => {
      const requiredLanes = requiredLanesForSource(sourceFile);
      const directTestPaths = directlyReferencingTests(sourceFile, nonMetaTests);
      const indirectObligation = sourceObligationFor(sourceFile);
      const evidenceLanes = new Set<TestObligationLane>([
        ...directTestPaths.flatMap(testLanesForPath),
        ...(indirectObligation?.lanes ?? [])
      ]);

      return Array.from(requiredLanes)
        .filter((lane) => !evidenceLanes.has(lane))
        .map((lane) => `${sourceFile} requires ${lane} test evidence`);
    });

    expect(requiredLaneGaps).toEqual([]);
  });
});

const productionSourceFiles = (): string[] =>
  ["src", "apps/api/src", "packages/contracts/src"]
    .flatMap(listFiles)
    .filter((path) => /\.(ts|tsx)$/.test(path))
    .filter((path) => !path.startsWith("src/generated/"))
    .filter((path) => !/\/index\.tsx?$/.test(path))
    .sort();

const nonMetaTestFiles = (): string[] =>
  listFiles("tests")
    .filter((path) => /\.(test|e2e)\.tsx?$/.test(path))
    .filter((path) => !path.startsWith("tests/meta/"))
    .sort();

const isDirectlyNamedInTests = (sourceFile: string, testCorpus: string): boolean => {
  const basename = sourceFile.split("/").at(-1) ?? sourceFile;
  const sourceName = basename.replace(/\.tsx?$/, "");
  return testCorpus.includes(sourceName);
};

const sourceObligationFor = (sourceFile: string): SourceTestObligation | undefined =>
  (indirectSourceTestObligations as Record<string, SourceTestObligation>)[sourceFile];

const directlyReferencingTests = (sourceFile: string, testPaths: readonly string[]): string[] => {
  const basename = sourceFile.split("/").at(-1) ?? sourceFile;
  const sourceName = basename.replace(/\.tsx?$/, "");
  return testPaths.filter((testPath) => readWorkspaceFile(testPath).includes(sourceName));
};

const requiredLanesForSource = (sourceFile: string): ReadonlySet<TestObligationLane> => {
  const lanes = new Set<TestObligationLane>();
  const basename = sourceFile.split("/").at(-1) ?? sourceFile;
  const roleText = `${sourceFile}\n${basename}`;
  const isUiSource =
    sourceFile.includes("/UI/") ||
    sourceFile.endsWith(".tsx") ||
    sourceFile.includes("src/core/ui/");

  if (sourceFile.includes("/Domain/")) {
    lanes.add("domain");
  }
  if (sourceFile.includes("/Application/")) {
    lanes.add("application");
  }
  if (sourceFile.includes("/Infrastructure/")) {
    lanes.add("integration");
  }
  if (sourceFile.includes("/PublicAPI/")) {
    lanes.add("contract");
  }
  if (isUiSource) {
    lanes.add("ui");
  }
  if (sourceFile.includes("src/app/composition/")) {
    lanes.add("composition");
  }

  if (
    !sourceFile.includes("src/core/platform/") &&
    /(Adapter|Provider|Repository|Registry|Resolver|Reader|Writer|Storage|Http|GraphQl|Probe)/i.test(
      roleText
    )
  ) {
    lanes.add("integration");
  }
  if (/(Handler|UseCase|ReadModel|CQRS|CommandHandler|QueryHandler)/i.test(roleText)) {
    lanes.add("application");
  }
  if (/(messages\.ts|MessageTypes|PublicAPI|Port|Dto|DTO|Contract)/i.test(roleText)) {
    lanes.add("contract");
  }
  if (isUiSource && /(Panel|Content|Boundary|Indicator|QueryOptions|overlayInteraction|PanelModel|tsx)/i.test(roleText)) {
    lanes.add("ui");
  }
  if (isUiSource && /(Panel|Content|Boundary|Indicator|overlayInteraction)/i.test(roleText)) {
    lanes.add("accessibility");
  }
  if (/(sanitize|Trusted|Auth|Permission|Diagnostics|Bridge|StagingUrl|Secret|Credential|ProviderHttp)/i.test(roleText)) {
    lanes.add("security");
  }
  if (basename.startsWith("validate")) {
    lanes.add("security");
  }
  if (/(Cache|Outbox|Stale|LastKnown|Retry|Replay|HandoffHistory|Audit|Health|Degraded|Version|clientStorage|pluginData)/i.test(roleText)) {
    lanes.add("resilience");
  }
  if (/(Figma|plugin|Plugin|Bridge|DevResource|CodegenSelection|clientStorage|pluginData|showUI)/i.test(roleText)) {
    lanes.add("runtime");
  }
  if (/(VisualDiff|DesignAst|ImplementationAst|Parser|Compiler|Snapshot|Cache|StaleWhile|sanitizeRichText)/i.test(roleText)) {
    lanes.add("performance");
  }
  if (
    /ComponentMap/i.test(roleText) &&
    (sourceFile.includes("/code-generation/") || sourceFile.includes("src/core/codegen/"))
  ) {
    lanes.add("performance");
  }

  if (sourceFile.includes("src/core/cache/") || sourceFile.includes("src/core/storage/")) {
    lanes.add("integration");
    lanes.add("resilience");
  }
  if (sourceFile.includes("src/core/errors/") || sourceFile.includes("src/core/security/")) {
    lanes.add("security");
    lanes.add("contract");
  }
  if (sourceFile.includes("src/core/figma/")) {
    lanes.add("runtime");
  }
  if (sourceFile.includes("src/core/http/")) {
    lanes.add("integration");
    lanes.add("security");
  }
  if (sourceFile.includes("src/core/messaging/")) {
    lanes.add("application");
    lanes.add("contract");
  }
  if (sourceFile.includes("src/core/platform/")) {
    lanes.add("contract");
  }
  if (sourceFile.includes("src/core/plugin-bridge/")) {
    lanes.add("runtime");
    lanes.add("security");
  }
  if (sourceFile.includes("src/core/product/")) {
    lanes.add("contract");
  }
  if (sourceFile.includes("src/core/text/")) {
    lanes.add("domain");
  }
  if (sourceFile.includes("src/core/ui/")) {
    lanes.add("ui");
  }
  if (sourceFile.includes("apps/api/src/")) {
    lanes.add("contract");
    lanes.add("runtime");
  }
  if (sourceFile.includes("packages/contracts/src/")) {
    lanes.add("contract");
    lanes.add("security");
  }

  return lanes;
};

const testLanesForPath = (testPath: string): TestObligationLane[] => {
  const lanes = new Set<TestObligationLane>();

  if (testPath.includes("/performance/")) {
    lanes.add("performance");
  }
  if (testPath.includes("/integration/")) {
    lanes.add("integration");
  }
  if (testPath.includes("/security/")) {
    lanes.add("security");
  }
  if (testPath.includes("/resilience/")) {
    lanes.add("resilience");
  }
  if (testPath.includes("/provider-contracts/") || testPath.includes("/provider-adapters/")) {
    lanes.add("contract");
    lanes.add("integration");
  }
  if (testPath.includes("/platform/") || testPath.includes("/architecture/")) {
    lanes.add("contract");
  }
  if (testPath.includes("/platform/")) {
    lanes.add("integration");
  }
  if (testPath.includes("/product/")) {
    lanes.add("contract");
  }
  if (testPath.includes("/ui/") || testPath.includes("/e2e/")) {
    lanes.add("ui");
  }
  if (testPath.endsWith(".test.tsx")) {
    lanes.add("ui");
  }
  if (testPath.includes("/e2e/")) {
    lanes.add("runtime");
  }
  if (
    testPath.includes("panels.test.tsx") ||
    testPath.includes("error-boundary.test.tsx") ||
    testPath.includes("app-async-activity.test.tsx") ||
    testPath.includes("rich-text-content.test.tsx") ||
    testPath.includes("overlay-interaction.test.ts")
  ) {
    lanes.add("accessibility");
  }
  if (testPath.includes("/app/")) {
    lanes.add("composition");
    lanes.add("runtime");
  }
  if (testPath.includes("mediator-setup.test.ts") || testPath.includes("composition.test.ts")) {
    lanes.add("application");
    lanes.add("integration");
  }
  if (testPath.includes("plugin-bridge") || testPath.includes("figma-runtime")) {
    lanes.add("security");
    lanes.add("runtime");
  }
  if (testPath.includes("plugin-backend")) {
    lanes.add("runtime");
  }
  if (testPath.includes("figma-snapshot")) {
    lanes.add("runtime");
    lanes.add("performance");
  }
  if (testPath.includes("documentation-provider-registry")) {
    lanes.add("integration");
  }
  if (testPath.includes("query-client") || testPath.includes("local-sync")) {
    lanes.add("resilience");
    lanes.add("ui");
  }
  if (testPath.includes("/core/")) {
    lanes.add("domain");
    lanes.add("contract");
  }
  if (testPath.includes("cache.test.ts")) {
    lanes.add("integration");
    lanes.add("resilience");
    lanes.add("performance");
  }
  if (testPath.includes("effect-http.test.ts") || testPath.includes("http.test.ts")) {
    lanes.add("integration");
    lanes.add("security");
  }
  if (testPath.includes("security.test.ts")) {
    lanes.add("security");
  }
  if (testPath.includes("query-invalidation.test.ts")) {
    lanes.add("ui");
    lanes.add("resilience");
  }
  if (testPath.includes("/code-generation/")) {
    lanes.add("domain");
    lanes.add("application");
    lanes.add("integration");
  }
  if (testPath.includes("/documentation-management/")) {
    lanes.add("domain");
    lanes.add("application");
    lanes.add("integration");
    lanes.add("contract");
    lanes.add("ui");
    lanes.add("accessibility");
  }
  if (testPath.includes("/implementation-intake/")) {
    lanes.add("domain");
    lanes.add("application");
    lanes.add("integration");
    lanes.add("ui");
  }
  if (testPath.includes("/settings-management/")) {
    lanes.add("domain");
    lanes.add("application");
    lanes.add("integration");
    lanes.add("security");
    lanes.add("resilience");
  }
  if (testPath.includes("/task-management/")) {
    lanes.add("domain");
    lanes.add("application");
    lanes.add("integration");
    lanes.add("resilience");
    lanes.add("runtime");
  }
  if (testPath.includes("/visual-qa/")) {
    lanes.add("domain");
    lanes.add("application");
    lanes.add("integration");
    lanes.add("ui");
    lanes.add("runtime");
  }
  if (testPath.includes("domain-value-objects.test.ts")) {
    lanes.add("security");
  }
  if (testPath.includes("/api/")) {
    lanes.add("domain");
    lanes.add("application");
    lanes.add("integration");
    lanes.add("contract");
    lanes.add("runtime");
    lanes.add("security");
  }
  if (testPath.includes("/contracts/")) {
    lanes.add("contract");
    lanes.add("security");
  }

  return Array.from(lanes);
};

const readWorkspaceFile = (path: string): string => {
  const cachedText = fileTextCache.get(path);
  if (cachedText !== undefined) {
    return cachedText;
  }

  const text = readFileSync(join(workspaceRoot, ...path.split("/")), "utf8");
  fileTextCache.set(path, text);
  return text;
};

const pathExists = (path: string): boolean => existsSync(join(workspaceRoot, ...path.split("/")));

const listFiles = (path: string): string[] => {
  const cachedFiles = fileListCache.get(path);
  if (cachedFiles !== undefined) {
    return cachedFiles;
  }

  const absolutePath = join(workspaceRoot, ...path.split("/"));
  if (!existsSync(absolutePath)) {
    fileListCache.set(path, []);
    return [];
  }

  const files = readdirSync(absolutePath).flatMap((entry) => {
    const entryPath = join(absolutePath, entry);
    const relativePath = relative(workspaceRoot, entryPath).replace(/\\/g, "/");
    return statSync(entryPath).isDirectory() ? listFiles(relativePath) : [relativePath];
  });
  fileListCache.set(path, files);
  return files;
};
