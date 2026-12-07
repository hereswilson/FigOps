import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import {
  providerApiContractInventoryEntries,
  providersByApiContractStrategy
} from "@core/platform/ProviderApiContractInventory";
import { providerApiSampleProfiles } from "@core/platform/ProviderApiSamples";
import { platformProviderCatalog } from "@core/platform/TrackerProviderKind";
import { providerDiagnosticProfiles } from "@modules/settings-management/Domain/ConnectionDiagnostics";

const workspaceRoot = process.cwd();

const governanceLanes = [
  {
    label: "slice-layer",
    requiredPaths: ["tests/meta/testing-governance.test.ts"],
    docEvidence: ["Slice/Layer Coverage", "Domain", "Application", "Infrastructure", "UI", "PublicAPI"]
  },
  {
    label: "feature",
    requiredPaths: ["docs/plan-checklist.md", "tests/product/competitive-feature-envelope.test.ts"],
    docEvidence: ["Feature Coverage"]
  },
  {
    label: "source-test-obligation",
    requiredPaths: ["tests/meta/source-test-obligations.test.ts"],
    docEvidence: ["Source-Test Obligation Governance", "new production source files", "test evidence"]
  },
  {
    label: "provider",
    requiredPaths: [
      "tests/platform/provider-api-samples.test.ts",
      "tests/platform/provider-api-contract-inventory.test.ts",
      "tests/platform/provider-live-harness.test.ts",
      "tests/provider-contracts/provider-contract-fixtures.test.ts",
      "tests/provider-adapters/provider-rollout.test.ts"
    ],
    docEvidence: ["Provider Coverage"]
  },
  {
    label: "live-provider",
    requiredPaths: [
      "docs/provider-live-testing.md",
      "scripts/run-provider-live-tests.mjs",
      "tests/live-providers/public-read.live.test.ts",
      "tests/live-providers/sandbox.live.test.ts"
    ],
    docEvidence: [
      "Live Provider Testing",
      "public-read canaries",
      "credentialed sandbox",
      "customer-owned demo"
    ]
  },
  {
    label: "generated-contract",
    requiredPaths: ["tests/platform/provider-api-contract-inventory.test.ts", "orval.config.ts"],
    docEvidence: ["Generated Contract Coverage", "Orval", "GraphQL"]
  },
  {
    label: "publicapi-cqrs-mediator",
    requiredPaths: ["tests/app/mediator-setup.test.ts", "tests/core/Mediator.test.ts"],
    docEvidence: ["PublicAPI / CQRS / Mediator Coverage"]
  },
  {
    label: "integration",
    requiredPaths: [
      "tests/integration/plugin-bridge-mediator.integration.test.ts",
      "tests/integration/api-contract-router.integration.test.ts",
      "tests/integration/provider-source-control.integration.test.ts"
    ],
    docEvidence: [
      "Integration Lane Coverage",
      "plugin bridge to mediator",
      "shared contracts to API router",
      "provider adapter through composition"
    ]
  },
  {
    label: "architecture-boundary",
    requiredPaths: [
      "tests/architecture/module-boundaries.test.ts",
      "tests/architecture/effect-architecture.test.ts",
      "scripts/check-module-boundaries.mjs"
    ],
    docEvidence: ["Architecture Boundary Coverage", "Clean Architecture"]
  },
  {
    label: "ui",
    requiredPaths: [
      "tests/ui/panels.test.tsx",
      "tests/ui/query-options.test.ts",
      "tests/ui/error-boundary.test.tsx",
      "tests/ui/visual-state-regression.test.tsx",
      "tests/e2e/plugin-ui.e2e.ts"
    ],
    docEvidence: ["UI Coverage", "accessibility"]
  },
  {
    label: "designer-hci-governance",
    requiredPaths: [
      "docs/designer-hci-knowledge-base.md",
      "tests/docs/designer-hci-knowledge-base.test.ts",
      "tests/meta/designer-hci-governance.test.ts"
    ],
    docEvidence: ["Designer/HCI Governance", "Completeness Matrix", "repo evidence"]
  },
  {
    label: "workflow-map",
    requiredPaths: [
      "src/app/workflows/WorkflowMap.ts",
      "src/app/workflows/WorkflowAudit.ts",
      "src/app/workflows/WorkflowAuditRubric.ts",
      "src/app/workflows/WorkflowAuditReport.ts",
      "docs/workflows/workflow-map.md",
      "docs/workflows/workflow-audit-method.md",
      "docs/workflows/workflow-audit-report.md",
      "tests/app/workflow-map.test.ts",
      "tests/app/workflow-audit-rubric.test.ts",
      "tests/docs/workflow-audit-method.test.ts",
      "tests/ui/workflow-map-ui-alignment.test.tsx"
    ],
    docEvidence: [
      "Workflow Map Governance",
      "Research-Backed Rubric",
      "dead-end flows",
      "provider capabilities",
      "write actions",
      "backend-assisted"
    ]
  },
  {
    label: "engineering-doctrine",
    requiredPaths: [
      "docs/engineering-doctrine.md",
      "docs/doctrine-pass-playbook.md",
      "docs/bulletproofing-scoreboard.md",
      "docs/bulletproofing-work-packages.md",
      "tests/docs/engineering-doctrine.test.ts",
      "tests/docs/doctrine-pass-playbook.test.ts",
      "tests/docs/bulletproofing-scoreboard.test.ts",
      "tests/docs/bulletproofing-work-packages.test.ts"
    ],
    docEvidence: [
      "Engineering Doctrine Governance",
      "Engineering Value Gate",
      "Bulletproofing Scoreboard",
      "Bulletproofing TDD Work Packages",
      "Doctrine Pass Playbook",
      "Automate These",
      "Review These"
    ]
  },
  {
    label: "mutation-quality",
    requiredPaths: ["stryker.config.mjs", "tests/resilience/fuzz-chaos.test.ts"],
    docEvidence: ["Mutation Quality Governance", "Stryker"]
  },
  {
    label: "coverage-threshold",
    requiredPaths: ["vitest.config.ts", "vitest.config.shared.ts"],
    docEvidence: ["Coverage Threshold Governance", "lines", "branches"]
  },
  {
    label: "accessibility",
    requiredPaths: ["tests/ui/panels.test.tsx", "eslint.config.mjs", "package.json"],
    docEvidence: ["Accessibility Lane Governance", "jest-axe", "jsx-a11y"]
  },
  {
    label: "cross-browser-device",
    requiredPaths: ["playwright.config.ts", "tests/e2e/plugin-ui.e2e.ts"],
    docEvidence: ["Cross-Browser/Device E2E Matrix", "Chromium", "Firefox", "WebKit", "mobile"]
  },
  {
    label: "figma-runtime",
    requiredPaths: [
      "tests/app/figma-runtime-readiness.test.ts",
      "tests/app/figma-runtime-smoke.test.ts",
      "tests/core/plugin-bridge.test.ts"
    ],
    docEvidence: ["Figma Runtime Coverage", "clientStorage", "plugin bridge"]
  },
  {
    label: "security",
    requiredPaths: [
      "docs/security-owasp-coverage.md",
      "tests/security/owasp-coverage.test.ts",
      "tests/security/owasp-hardening.test.ts",
      "tests/security/osv-scanner-wrapper.test.ts",
      "tests/security/socket-scan-wrapper.test.ts",
      "tests/core/security.test.ts"
    ],
    docEvidence: ["Security Coverage", "OWASP"]
  },
  {
    label: "dependency-update-governance",
    requiredPaths: [
      "scripts/check-dependency-updates.mjs",
      "docs/dependency-update-governance.md",
      "tests/meta/dependency-update-governance.test.ts"
    ],
    docEvidence: [
      "Dependency Update Governance",
      "Exact Pin Policy",
      "Breaking-Change Review",
      "Documented Feature Review",
      "TDD Adoption Decision"
    ]
  },
  {
    label: "resilience",
    requiredPaths: [
      "tests/resilience/fuzz-chaos.test.ts",
      "tests/task-management/outbox-domain.test.ts",
      "tests/task-management/last-known-cache.test.ts",
      "tests/settings-management/provider-health.test.ts"
    ],
    docEvidence: ["Resilience Coverage", "outbox", "stale-while-revalidate"]
  },
  {
    label: "data-migration-versioning",
    requiredPaths: [
      "tests/task-management/outbox-repository.test.ts",
      "tests/task-management/last-known-cache.test.ts",
      "tests/task-management/handoff-history.test.ts"
    ],
    docEvidence: ["Data Migration/Versioning Coverage", "schema version", "legacy"]
  },
  {
    label: "concurrency-race",
    requiredPaths: [
      "tests/task-management/stale-while-revalidate-readers.test.ts",
      "tests/ui/query-options.test.ts",
      "tests/core/query-invalidation.test.ts"
    ],
    docEvidence: ["Concurrency/Race Behavior Coverage", "deduplication", "race"]
  },
  {
    label: "performance",
    requiredPaths: [
      "tests/performance/latencyBudget.ts",
      "tests/performance/performanceReport.ts",
      "tests/performance/performance-report.test.ts",
      "tests/performance/layer-performance.test.ts",
      "tests/performance/workflow-performance.test.ts",
      "tests/performance/hot-path-performance.test.tsx",
      "tests/performance/effect-transport-performance.test.ts"
    ],
    docEvidence: ["Performance Coverage", "p95", "p99", "budget"]
  },
  {
    label: "backend-todo",
    requiredPaths: [
      "docs/deep-native-with-backend.md",
      "tests/provider-adapters/backend-deep-native-rollout.test.ts"
    ],
    docEvidence: ["Backend-Only Todo Governance", "OAuth custody", "scheduled sync"]
  },
  {
    label: "backend-scaffold",
    requiredPaths: [
      "apps/api/src/Presentation/ApiRouter.ts",
      "apps/api/src/Domain/BackendRequestSecurity.ts",
      "apps/api/src/Infrastructure/InMemoryRateLimiter.ts",
      "apps/api/migrations/0001_backend_state.sql",
      "apps/api/wrangler.toml",
      "src/app/backend/PluginBackendClient.ts",
      "packages/contracts/src/index.ts",
      "tests/api/api-router.test.ts",
      "tests/api/backend-production-hardening.test.ts",
      "tests/api/backend-runtime-worker.test.ts",
      "tests/api/backend-migrations.test.ts",
      "tests/integration/plugin-backend-api.integration.test.ts",
      "tests/performance/backend-performance.test.ts",
      "tests/contracts/shared-contracts.test.ts"
    ],
    docEvidence: [
      "Backend Scaffold Governance",
      "apps/api",
      "packages/contracts",
      "correlation IDs",
      "rate-limit behavior",
      "D1 migration",
      "backend p50/p95/p99"
    ]
  },
  {
    label: "release-package-smoke",
    requiredPaths: [
      "tests/app/figma-import-preflight.test.ts",
      "tests/app/figma-runtime-readiness.test.ts",
      "scripts/figma-import-preflight.mjs",
      "scripts/copy-manifest.mjs",
      "manifest.json"
    ],
    docEvidence: ["Release/Package Smoke Coverage", "dist/manifest.json", "figma:preflight", "generated files"]
  },
  {
    label: "privacy-compliance",
    requiredPaths: [
      "docs/security-owasp-coverage.md",
      "tests/app/query-client.test.ts",
      "tests/core/app-error.test.ts",
      "tests/task-management/local-audit-timeline.test.ts"
    ],
    docEvidence: ["Privacy/Compliance Coverage", "local-only", "retention", "redaction"]
  },
  {
    label: "manual-verification",
    requiredPaths: ["docs/manual-figma-runtime-verification.md"],
    docEvidence: ["Manual Verification Governance", "Figma Desktop", "manual checklist"]
  },
  {
    label: "tooling-verification",
    requiredPaths: [
      "package.json",
      "vitest.config.ts",
      "vitest.config.node.ts",
      "vitest.config.shared.ts",
      ".dependency-cruiser.cjs",
      "knip.json"
    ],
    docEvidence: ["Tooling/Verification Coverage", "verify:full"]
  },
  {
    label: "test-harness-manifest",
    requiredPaths: [
      "tests/meta/test-harness-manifest.ts",
      "tests/meta/test-harness-manifest.test.ts",
      "docs/testing-governance.md"
    ],
    docEvidence: [
      "Test Harness Manifest",
      "environment",
      "cost",
      "cadence",
      "requiresNetwork",
      "requiresCredentials"
    ]
  },
  {
    label: "test-evidence-registry",
    requiredPaths: ["docs/test-evidence-registry.md", "tests/docs/test-evidence-registry.test.ts"],
    docEvidence: [
      "Test Evidence Registry",
      "source material",
      "source quality tier",
      "last-reviewed",
      "test-data provenance"
    ]
  }
] as const;

const sliceTestMatrix = {
  "code-generation": {
    Domain: ["tests/code-generation/design-ast.test.ts"],
    Application: ["tests/code-generation/design-model-application.test.ts"],
    Infrastructure: ["tests/code-generation/code-generation.test.ts"],
    PublicAPI: ["tests/app/mediator-setup.test.ts"],
    UI: ["tests/ui/panels.test.tsx"]
  },
  "documentation-management": {
    Domain: [
      "tests/provider-contracts/documentation-provider-contract.test.ts",
      "tests/documentation-management/documentation-management.test.tsx"
    ],
    Application: ["tests/documentation-management/documentation-management.test.tsx"],
    Infrastructure: [
      "tests/provider-contracts/documentation-provider-contract.test.ts",
      "tests/app/documentation-provider-registry.test.ts"
    ],
    PublicAPI: [
      "tests/documentation-management/documentation-management.test.tsx",
      "tests/app/mediator-setup.test.ts"
    ],
    UI: ["tests/documentation-management/documentation-management.test.tsx"]
  },
  "implementation-intake": {
    Domain: [
      "tests/implementation-intake/implementation-intake.test.ts",
      "tests/implementation-intake/design-comparison-history.test.ts",
      "tests/app/design-comparison-history.test.ts"
    ],
    Application: [
      "tests/implementation-intake/implementation-intake.test.ts",
      "tests/integration/implementation-composition-history.integration.test.ts"
    ],
    Infrastructure: [
      "tests/implementation-intake/implementation-intake.test.ts",
      "tests/integration/approval-storage-safety.integration.test.ts",
      "tests/integration/qa-approval-persistence.integration.test.ts"
    ],
    PublicAPI: [
      "tests/app/mediator-setup.test.ts",
      "tests/app/audit-bridge-contracts.test.ts",
      "tests/integration/implementation-composition-history.integration.test.ts"
    ],
    UI: [
      "tests/implementation-intake/implementation-difference-groups.test.ts",
      "tests/ui/panels.test.tsx",
      "tests/ui/design-baseline-action.test.tsx"
    ]
  },
  "settings-management": {
    Domain: [
      "tests/settings-management/domain-value-objects.test.ts",
      "tests/settings-management/connection-diagnostics.test.ts"
    ],
    Application: [
      "tests/settings-management/cqrs-read-model.test.ts",
      "tests/settings-management/provider-health.test.ts"
    ],
    Infrastructure: [
      "tests/settings-management/settings.test.ts",
      "tests/settings-management/connection-permission-probe.test.ts"
    ],
    PublicAPI: ["tests/app/mediator-setup.test.ts"],
    UI: [
      "tests/settings-management/settings-panel-model.test.ts",
      "tests/ui/panels.test.tsx",
      "tests/ui/query-options.test.ts"
    ]
  },
  "task-management": {
    Domain: [
      "tests/task-management/domain-value-objects.test.ts",
      "tests/task-management/outbox-domain.test.ts",
      "tests/task-management/rich-text-content.test.tsx"
    ],
    Application: [
      "tests/task-management/cqrs-read-model.test.ts",
      "tests/task-management/outbox-application.test.ts",
      "tests/task-management/local-audit-application.test.ts"
    ],
    Infrastructure: [
      "tests/task-management/task-management-core.test.ts",
      "tests/task-management/task-management-source-control.test.ts",
      "tests/task-management/task-management-issue-trackers.test.ts",
      "tests/task-management/task-management-provider-writes.test.ts",
      "tests/provider-contracts/effect-provider-adapters.test.ts",
      "tests/provider-contracts/grid-provider-contract.test.ts"
    ],
    PublicAPI: ["tests/app/mediator-setup.test.ts"],
    UI: [
      "tests/ui/panels.test.tsx",
      "tests/task-management/rich-text-content.test.tsx",
      "tests/ui/query-options.test.ts"
    ]
  },
  "visual-qa": {
    Domain: [
      "tests/visual-qa/domain-value-objects.test.ts",
      "tests/visual-qa/visual-qa.test.ts"
    ],
    Application: ["tests/visual-qa/visual-qa.test.ts"],
    Infrastructure: [
      "tests/visual-qa/visual-qa.test.ts",
      "tests/integration/approval-storage-safety.integration.test.ts",
      "tests/integration/qa-approval-persistence.integration.test.ts"
    ],
    PublicAPI: ["tests/app/mediator-setup.test.ts"],
    UI: ["tests/visual-qa/overlay-interaction.test.ts", "tests/ui/panels.test.tsx"]
  }
} satisfies Record<string, Partial<Record<ModuleLayer, readonly string[]>>>;

const publicApiGovernance = {
  "code-generation": {
    messageObject: "CodegenMessageTypes",
    registration: ["src/app/composition/CodeGenerationComposition.ts"],
    coverage: [
      "tests/code-generation/code-generation.test.ts",
      "tests/app/mediator-setup.test.ts",
      "tests/app/audit-bridge-contracts.test.ts",
      "tests/implementation-intake/current-selection-comparison.test.ts"
    ]
  },
  "documentation-management": {
    messageObject: "DocumentationMessageTypes",
    registration: ["src/app/composition/DocumentationComposition.ts"],
    coverage: [
      "tests/documentation-management/documentation-management.test.tsx",
      "tests/app/mediator-setup.test.ts"
    ]
  },
  "implementation-intake": {
    messageObject: "ImplementationIntakeMessageTypes",
    registration: ["src/app/composition/ImplementationIntakeComposition.ts"],
    coverage: [
      "tests/implementation-intake/implementation-intake.test.ts",
      "tests/app/mediator-setup.test.ts",
      "tests/app/audit-bridge-contracts.test.ts",
      "tests/integration/implementation-composition-history.integration.test.ts"
    ]
  },
  "settings-management": {
    messageObject: "SettingsMessageTypes",
    registration: ["src/app/composition/SettingsComposition.ts"],
    coverage: ["tests/settings-management/settings.test.ts", "tests/app/mediator-setup.test.ts"]
  },
  "task-management": {
    messageObject: "TaskMessageTypes",
    registration: ["src/app/composition/TaskComposition.ts"],
    coverage: [
      "tests/task-management/task-management-core.test.ts",
      "tests/task-management/task-management-provider-writes.test.ts",
      "tests/task-management/cqrs-read-model.test.ts",
      "tests/app/mediator-setup.test.ts"
    ]
  },
  "visual-qa": {
    messageObject: "VisualQaMessageTypes",
    registration: ["src/app/composition/VisualQaComposition.ts"],
    coverage: ["tests/visual-qa/visual-qa.test.ts", "tests/app/mediator-setup.test.ts"]
  }
} satisfies Record<
  string,
  {
    readonly messageObject: string;
    readonly registration: readonly string[];
    readonly coverage: readonly string[];
  }
>;

type ModuleLayer = "Domain" | "Application" | "Infrastructure" | "PublicAPI" | "UI";

describe("testing governance catalog", () => {
  it("documents and enforces every high-level testing lane", () => {
    const governanceDoc = readWorkspaceFile("docs/testing-governance.md");

    governanceLanes.forEach((lane) => {
      lane.requiredPaths.forEach((path) => {
        expect(pathExists(path), `${lane.label} requires ${path}`).toBe(true);
      });
      lane.docEvidence.forEach((evidence) => {
        expect(governanceDoc, `${lane.label} docs should mention ${evidence}`).toContain(evidence);
      });
    });
  });

  it("keeps every module layer with source files mapped to at least one concrete test file", () => {
    const modules = directoryNames("src/modules");

    expect(Object.keys(sliceTestMatrix).sort()).toEqual(modules.sort());

    modules.forEach((moduleName) => {
      const modulePath = `src/modules/${moduleName}`;
      const implementedLayers = directoryNames(modulePath).filter((layer): layer is ModuleLayer =>
        isModuleLayer(layer)
      );
      const matrixEntry: Partial<Record<ModuleLayer, readonly string[]>> =
        sliceTestMatrix[moduleName as keyof typeof sliceTestMatrix];
      const governedLayers = Object.keys(matrixEntry);

      expect(governedLayers.sort(), `${moduleName} layer test matrix`).toEqual(
        implementedLayers.sort()
      );

      implementedLayers.forEach((layer) => {
        const sourceFiles = listFiles(`${modulePath}/${layer}`).filter((path) =>
          /\.(ts|tsx)$/.test(path)
        );
        if (sourceFiles.length === 0) {
          return;
        }

        const coverage = matrixEntry[layer] ?? [];
        expect(coverage.length, `${moduleName}/${layer} needs governed test coverage`).toBeGreaterThan(
          0
        );
        coverage.forEach((path: string) => {
          expect(pathExists(path), `${moduleName}/${layer} mapped test is missing: ${path}`).toBe(
            true
          );
        });
      });
    });
  });

  it("keeps module root barrels governed as compatibility-only surfaces", () => {
    const modules = directoryNames("src/modules");
    const compatibilityNotice =
      "Compatibility barrel for tests and legacy imports; production code must use explicit layer paths or PublicAPI.";
    const missingNotices: string[] = [];
    const productionRootImports: string[] = [];

    modules.forEach((moduleName) => {
      const barrelPath = `src/modules/${moduleName}/index.ts`;
      if (!pathExists(barrelPath)) {
        return;
      }

      const source = readWorkspaceFile(barrelPath);
      if (!source.includes(compatibilityNotice)) {
        missingNotices.push(barrelPath);
      }
    });

    listFiles("src")
      .filter((path) => /\.(ts|tsx)$/.test(path))
      .filter((path) => !/^src\/modules\/[^/]+\/index\.ts$/.test(path))
      .forEach((path) => {
        const source = readWorkspaceFile(path);
        const broadModuleImport = /(?:from\s+|import\s*)["']@modules\/([^/"']+)["']/g;
        for (const match of source.matchAll(broadModuleImport)) {
          if (modules.includes(match[1])) {
            productionRootImports.push(`${path} imports @modules/${match[1]}`);
          }
        }
      });

    expect(missingNotices).toEqual([]);
    expect(productionRootImports).toEqual([]);
  });

  it("keeps PublicAPI message objects covered by mediator or contract tests", () => {
    Object.entries(publicApiGovernance).forEach(([moduleName, governance]) => {
      const messagesPath = `src/modules/${moduleName}/PublicAPI/messages.ts`;
      const source = readWorkspaceFile(messagesPath);
      const messageKeys = messageObjectKeys(source, governance.messageObject);
      const messageKinds = messageKindsByKey(source, governance.messageObject);
      const registrationSources = governance.registration.map(readWorkspaceFile).join("\n");

      expect(messageKeys.length, `${moduleName} should expose message constants`).toBeGreaterThan(0);
      governance.registration.forEach((path) => {
        expect(pathExists(path), `${moduleName} registration source is missing ${path}`).toBe(true);
      });
      governance.coverage.forEach((path) => {
        expect(pathExists(path), `${moduleName} PublicAPI coverage is missing ${path}`).toBe(true);
      });

      const missingBackings: string[] = [];
      const missingRegistrations: string[] = [];

      messageKeys.forEach((key) => {
        const kind = messageKinds[key];
        if (!kind) {
          missingBackings.push(`${moduleName}.${key}`);
          return;
        }

        if (
          kind !== "Event" &&
          !registrationSources.includes(`${governance.messageObject}.${key}`)
        ) {
          missingRegistrations.push(`${moduleName}.${key}`);
        }
      });

      expect(missingBackings, `${moduleName} messages without typed classes`).toEqual([]);
      expect(missingRegistrations, `${moduleName} commands/queries without registration`).toEqual(
        []
      );
    });
  });

  it("keeps every cataloged provider covered by setup, diagnostics, samples, and API contract strategy", () => {
    const providers = Object.keys(platformProviderCatalog).sort();

    expect(Object.keys(providerApiSampleProfiles).sort()).toEqual(providers);
    expect(Object.keys(providerDiagnosticProfiles).sort()).toEqual(providers);
    expect(providerApiContractInventoryEntries.map((entry) => entry.provider).sort()).toEqual(
      providers
    );

    providers
      .filter((provider) => provider !== "none")
      .forEach((provider) => {
        const metadata = platformProviderCatalog[provider as keyof typeof platformProviderCatalog];
        const sampleProfile =
          providerApiSampleProfiles[provider as keyof typeof providerApiSampleProfiles];
        const diagnosticProfile =
          providerDiagnosticProfiles[provider as keyof typeof providerDiagnosticProfiles];

        expect(sampleProfile.officialDocs.length, `${provider} needs official docs`).toBeGreaterThan(
          0
        );
        expect(sampleProfile.notes.length, `${provider} needs sample-profile notes`).toBeGreaterThan(
          0
        );
        expect(
          diagnosticProfile.pluginChecks.length +
            diagnosticProfile.requiredScopes.length +
            diagnosticProfile.backendAssistedChecks.length,
          `${provider} needs diagnostic guidance`
        ).toBeGreaterThan(0);
        metadata.roles.forEach((role) => {
          expect(
            sampleProfile.sampleRequests.some((request) => request.role === role),
            `${provider} should include a sample request for role ${role}`
          ).toBe(true);
        });
      });
  });

  it("keeps generated and GraphQL provider contracts in their dedicated test lanes", () => {
    const orvalTargets = providerApiContractInventoryEntries.flatMap((entry) =>
      entry.generatedTargets.map((target) => ({ provider: entry.provider, target }))
    );

    orvalTargets.forEach(({ target }) => {
      expect(pathExists(`docs/openapi/${target}.openapi.yaml`), `${target} OpenAPI source`).toBe(
        true
      );
      expect(pathExists(`src/generated/openapi/${target}.ts`), `${target} generated client`).toBe(
        true
      );
    });

    providersByApiContractStrategy("graphql").forEach((provider) => {
      const providerMentioned = readWorkspaceFile(
        "tests/platform/provider-api-contract-inventory.test.ts"
      ).includes(`"${provider}"`);
      expect(providerMentioned, `${provider} GraphQL strategy should be inventory-tested`).toBe(
        true
      );
    });
  });

  it("keeps package verification scripts aligned with the governance lanes", () => {
    const packageJson = JSON.parse(readWorkspaceFile("package.json")) as {
      readonly devDependencies?: Record<string, string>;
      readonly scripts: Record<string, string>;
    };

    [
      "typecheck",
      "lint",
      "lint:architecture",
      "lint:dependencies",
      "analyze:knip",
      "react:doctor",
      "security:osv",
      "security:socket",
      "dependency:check",
      "figma:preflight",
      "api:typecheck",
      "contracts:typecheck",
      "test",
      "test:api",
      "test:backend",
      "test:coverage",
      "test:integration",
      "test:mutation:dry",
      "test:e2e",
      "test:dast",
      "test:provider-live:public",
      "test:provider-live:sandbox",
      "test:select-lanes",
      "test:governance",
      "test:performance",
      "docs:links",
      "docs:links:live",
      "release:evidence",
      "test:providers",
      "test:runtime",
      "test:ui-rubric",
      "test:visual-regression",
      "verify:fast",
      "verify:providers",
      "verify:full",
      "verify:ci"
    ].forEach((scriptName) => {
      expect(packageJson.scripts[scriptName], `missing package script ${scriptName}`).toBeDefined();
    });

    expect(packageJson.scripts["test"]).toContain("--exclude tests/performance/**");
    expect(packageJson.scripts["test"]).toContain("--exclude tests/live-providers/**");
    expect(packageJson.scripts["test:performance"]).toContain("tests/performance");
    expect(packageJson.scripts["test:integration"]).toContain("tests/integration");
    expect(packageJson.scripts["test:dast"]).toContain("security-dast.e2e.ts");
    expect(packageJson.scripts["test:provider-live:public"]).toContain(
      "run-provider-live-tests.mjs public-read"
    );
    expect(packageJson.scripts["test:provider-live:sandbox"]).toContain(
      "run-provider-live-tests.mjs sandbox"
    );
    expect(packageJson.scripts["react:doctor"]).toContain("react-doctor .");
    expect(packageJson.scripts["react:doctor"]).not.toContain("react-doctor scan");
    expect(packageJson.scripts["security:socket"]).toBe("node scripts/run-socket-scan.mjs");
    expect(packageJson.scripts["dependency:check"]).toBe(
      "node scripts/check-dependency-updates.mjs --workspace"
    );
    expect(packageJson.devDependencies).toHaveProperty("socket");
    expect(packageJson.scripts["verify:full"]).toContain("test:coverage");
    expect(packageJson.scripts["verify:full"]).toContain("test:integration");
    expect(packageJson.scripts["verify:full"]).toContain("dependency:check");
    expect(packageJson.scripts["verify:full"]).toContain("figma:preflight");
    expect(packageJson.scripts["verify:full"]).toContain("security:osv");
    expect(packageJson.scripts["verify:full"]).not.toContain("test:provider-live");
    expect(packageJson.scripts["verify:full"]).not.toContain("security:socket");
    expect(packageJson.scripts["test:api"]).toContain("tests/api");
    expect(packageJson.scripts["test:api"]).toContain("tests/contracts");
    expect(packageJson.scripts["test:backend"]).toContain("backend-performance.test.ts");
    expect(packageJson.scripts["test:backend"]).toContain("plugin-backend-api.integration.test.ts");
  });

  it("keeps release tooling aligned with contract surfaces and stable E2E startup", () => {
    const knipConfig = JSON.parse(readWorkspaceFile("knip.json")) as {
      readonly ignoreBinaries?: readonly string[];
      readonly ignoreIssues: Record<string, readonly string[]>;
      readonly ignoreDependencies?: readonly string[];
    };
    const playwrightConfig = readWorkspaceFile("playwright.config.ts");

    [
      "src/core/design/**/*.ts",
      "src/core/implementation/**/*.ts",
      "src/modules/task-management/Infrastructure/**/*Provider*.ts",
      "src/modules/task-management/Infrastructure/*Mapping.ts",
      "src/modules/task-management/Infrastructure/*Schemas.ts",
      "src/modules/task-management/Infrastructure/*Types.ts",
      "src/app/workflows/**/*.ts",
      "tests/performance/**/*.ts",
      "src/modules/**/PublicAPI/contracts.ts"
    ].forEach((contractSurface) => {
      expect(knipConfig.ignoreIssues[contractSurface] ?? []).toContain("types");
    });
    expect(knipConfig.ignoreBinaries ?? []).toEqual(expect.arrayContaining(["cmd.exe", "winget"]));

    expect(playwrightConfig).toContain("node node_modules/vite/bin/vite.js");
    expect(playwrightConfig).toContain("--host 127.0.0.1");
    expect(playwrightConfig).not.toContain('command: "pnpm dev"');
    expect(knipConfig.ignoreDependencies ?? []).toContain("socket");
  });

  it("keeps best-practice test-lane configuration explicit", () => {
    const packageJson = JSON.parse(readWorkspaceFile("package.json")) as {
      readonly devDependencies?: Record<string, string>;
      readonly scripts: Record<string, string>;
    };
    const vitestConfig = readWorkspaceFile("vitest.config.ts");
    const vitestSharedConfig = readWorkspaceFile("vitest.config.shared.ts");
    const strykerConfig = readWorkspaceFile("stryker.config.mjs");
    const playwrightConfig = readWorkspaceFile("playwright.config.ts");
    const orvalConfig = readWorkspaceFile("orval.config.ts");
    const latencyBudget = readWorkspaceFile("tests/performance/latencyBudget.ts");
    const performanceReport = readWorkspaceFile("tests/performance/performanceReport.ts");
    const figmaReadiness = readWorkspaceFile("tests/app/figma-runtime-readiness.test.ts");
    const manualChecklist = readWorkspaceFile("docs/manual-figma-runtime-verification.md");

    ["lines", "functions", "branches", "statements"].forEach((threshold) => {
      expect(vitestSharedConfig, `coverage threshold ${threshold}`).toMatch(
        new RegExp(`${threshold}:\\s*\\d+`)
      );
    });
    expect(vitestConfig).toContain("environment: \"jsdom\"");
    expect(vitestConfig).toContain("figOpsCoverage");
    expect(vitestSharedConfig).toContain('"src/**/*.{ts,tsx}"');
    expect(vitestSharedConfig).toContain('"apps/api/src/**/*.ts"');
    expect(vitestSharedConfig).toContain('"packages/contracts/src/**/*.ts"');
    expect(vitestSharedConfig).toContain("json-summary");
    expect(readWorkspaceFile("vitest.config.node.ts")).toContain("environment: \"node\"");

    expect(packageJson.scripts["test"]).toContain("--exclude tests/performance/**");
    expect(packageJson.scripts["test:performance"]).toContain("tests/performance");
    expect(packageJson.scripts["verify:full"]).toContain("test:performance");
    expect(latencyBudget).toContain("TailLatencyMetrics");
    expect(latencyBudget).toContain("p50Ms");
    expect(latencyBudget).toContain("p95Ms");
    expect(latencyBudget).toContain("p99Ms");
    expect(latencyBudget).toContain("expectTailLatencyWithinBudget");
    expect(performanceReport).toContain("rankPerformanceEntries");
    expect(performanceReport).toContain("writePerformanceReport");
    expect(performanceReport).toContain("Budget p50 ms");
    expect(performanceReport).toContain("Budget p95 ms");
    expect(performanceReport).toContain("Budget p99 ms");
    expect(readWorkspaceFile("tests/performance/performance-report.test.ts")).toContain(
      "ranks entries by p99, then p95, then p50"
    );
    expect(readWorkspaceFile("tests/performance/workflow-performance.test.ts")).toContain(
      "reports/performance"
    );
    expect(readWorkspaceFile("tests/performance/hot-path-performance.test.tsx")).toContain(
      "reports/performance"
    );

    ["high", "low", "break"].forEach((threshold) => {
      expect(strykerConfig, `mutation threshold ${threshold}`).toMatch(
        new RegExp(`${threshold}:\\s*\\d+`)
      );
    });
    expect(strykerConfig).toContain("coverageAnalysis: \"perTest\"");
    expect(strykerConfig).toContain("src/modules/task-management/Domain/sanitizeRichText.ts");

    expect(packageJson.devDependencies).toHaveProperty("jest-axe");
    expect(packageJson.devDependencies).toHaveProperty("eslint-plugin-jsx-a11y");
    expect(readWorkspaceFile("tests/ui/panels.test.tsx")).toContain("axe");
    expect(readWorkspaceFile("eslint.config.mjs")).toContain("jsx-a11y");

    [
      "chromium-desktop",
      "firefox-desktop",
      "webkit-desktop",
      "mobile-chrome"
    ].forEach((projectName) => {
      expect(playwrightConfig, `missing Playwright project ${projectName}`).toContain(
        `name: "${projectName}"`
      );
    });

    expect(readWorkspaceFile("tests/task-management/outbox-repository.test.ts")).toContain(
      "version: 1"
    );
    expect(readWorkspaceFile("tests/task-management/last-known-cache.test.ts")).toContain(
      "version: 1"
    );
    expect(readWorkspaceFile("tests/task-management/handoff-history.test.ts")).toContain(
      "malformed or unsafe stored plugin data"
    );

    expect(readWorkspaceFile("tests/ui/panels.test.tsx")).toContain("deduplicates");
    expect(readWorkspaceFile("tests/core/query-invalidation.test.ts")).toContain("invalidates");
    expect(readWorkspaceFile("tests/task-management/stale-while-revalidate-readers.test.ts")).toContain(
      "stale-while-revalidate"
    );

    expect(figmaReadiness).toContain("dist/manifest.json");
    expect(figmaReadiness).toContain("manifest.networkAccess.allowedDomains");
    expect(readWorkspaceFile("tests/app/figma-import-preflight.test.ts")).toContain(
      "Figma import preflight passed"
    );
    expect(orvalConfig).toContain("src/generated/openapi");

    expect(readWorkspaceFile("docs/security-owasp-coverage.md")).toContain("OWASP-PRIVACY-TOP10");
    expect(readWorkspaceFile("tests/app/query-client.test.ts")).toContain("[redacted]");
    expect(readWorkspaceFile("tests/task-management/local-audit-timeline.test.ts")).toContain(
      "bounded redacted timeline"
    );

    expect(manualChecklist).toContain("Figma Desktop");
    expect(manualChecklist).toContain("dist/manifest.json");
    expect(manualChecklist).toContain("figma.clientStorage");
  });
});

const readWorkspaceFile = (path: string): string =>
  readFileSync(join(workspaceRoot, ...path.split("/")), "utf8");

const pathExists = (path: string): boolean => existsSync(join(workspaceRoot, ...path.split("/")));

function directoryNames(path: string): string[] {
  const absolutePath = join(workspaceRoot, ...path.split("/"));
  return readdirSync(absolutePath)
    .filter((entry) => statSync(join(absolutePath, entry)).isDirectory())
    .sort();
}

function listFiles(path: string): string[] {
  const absolutePath = join(workspaceRoot, ...path.split("/"));
  if (!existsSync(absolutePath)) {
    return [];
  }

  return readdirSync(absolutePath).flatMap((entry) => {
    const entryPath = join(absolutePath, entry);
    const relativePath = relative(workspaceRoot, entryPath).replace(/\\/g, "/");
    return statSync(entryPath).isDirectory() ? listFiles(relativePath) : [relativePath];
  });
}

const isModuleLayer = (value: string): value is ModuleLayer =>
  ["Domain", "Application", "Infrastructure", "PublicAPI", "UI"].includes(value);

const messageObjectKeys = (source: string, objectName: string): string[] => {
  const body = source.match(new RegExp(`export const ${objectName} = \\{([\\s\\S]*?)\\} as const;`));
  if (!body) {
    return [];
  }

  return Array.from(body[1].matchAll(/^\s+([a-zA-Z0-9_]+):\s*"[^"]+"/gm)).map((match) => match[1]);
};

const messageKindsByKey = (
  source: string,
  objectName: string
): Record<string, "Command" | "Query" | "Event"> => {
  const kinds: Record<string, "Command" | "Query" | "Event"> = {};
  const classMatcher = new RegExp(
    `export class\\s+\\w+\\s+implements\\s+(Command|Query|Event)(?:<[^>]+>)?\\s*\\{[\\s\\S]*?readonly type = ${objectName}\\.([a-zA-Z0-9_]+);`,
    "g"
  );

  for (const match of source.matchAll(classMatcher)) {
    kinds[match[2]] = match[1] as "Command" | "Query" | "Event";
  }

  return kinds;
};
