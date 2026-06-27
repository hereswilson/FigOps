type TestHarnessEnvironment =
  | "node"
  | "jsdom"
  | "browser"
  | "figma-runtime-fake"
  | "cloudflare-worker"
  | "live-provider"
  | "static-analysis";

type TestHarnessCost = "cheap" | "moderate" | "expensive" | "quota-sensitive";

type TestHarnessCadence =
  | "inner-loop"
  | "pre-push"
  | "full-ci"
  | "release"
  | "opt-in-live";

export interface TestHarnessLane {
  readonly id: string;
  readonly script: string;
  readonly command: string;
  readonly runner: "vitest" | "playwright" | "node-script" | "stryker" | "static-tool";
  readonly purpose: string;
  readonly environment: TestHarnessEnvironment;
  readonly cost: TestHarnessCost;
  readonly cadence: readonly TestHarnessCadence[];
  readonly deterministic: boolean;
  readonly requiresNetwork: boolean;
  readonly requiresCredentials: boolean;
  readonly folderRoots: readonly string[];
  readonly releaseProfile?: "release";
  readonly disallowedProfiles?: readonly string[];
}

export const testHarnessLanes = [
  {
    id: "default",
    script: "test",
    command:
      "vitest run --exclude tests/performance/** --exclude tests/integration/** --exclude tests/live-providers/**",
    runner: "vitest",
    purpose: "Runs deterministic local behavioral tests while excluding costly or credentialed lanes.",
    environment: "jsdom",
    cost: "moderate",
    cadence: ["inner-loop", "pre-push", "full-ci"],
    deterministic: true,
    requiresNetwork: false,
    requiresCredentials: false,
    folderRoots: ["tests"]
  },
  {
    id: "api",
    script: "test:api",
    command: "vitest run --config vitest.config.node.ts tests/api tests/contracts",
    runner: "vitest",
    purpose: "Verifies the Worker-compatible API boundary and shared contracts.",
    environment: "cloudflare-worker",
    cost: "cheap",
    cadence: ["inner-loop", "pre-push", "full-ci"],
    deterministic: true,
    requiresNetwork: false,
    requiresCredentials: false,
    folderRoots: ["tests/api", "tests/contracts", "apps/api", "packages/contracts"]
  },
  {
    id: "backend",
    script: "test:backend",
    command:
      "pnpm test:api && vitest run --config vitest.config.node.ts tests/integration/api-contract-router.integration.test.ts tests/integration/plugin-backend-api.integration.test.ts tests/integration/plugin-backend-transport.integration.test.ts && vitest run tests/performance/backend-performance.test.ts",
    runner: "vitest",
    purpose:
      "Composes deterministic backend API, plugin/backend integration, and backend p50/p95/p99 performance checks.",
    environment: "cloudflare-worker",
    cost: "moderate",
    cadence: ["pre-push", "full-ci", "release"],
    deterministic: true,
    requiresNetwork: false,
    requiresCredentials: false,
    folderRoots: ["tests/api", "tests/integration", "tests/performance", "apps/api"]
  },
  {
    id: "contracts",
    script: "test:contracts",
    command: "vitest run --config vitest.config.node.ts tests/provider-contracts",
    runner: "vitest",
    purpose: "Checks provider contract fixtures, DTO containment, and adapter behavior.",
    environment: "node",
    cost: "moderate",
    cadence: ["pre-push", "full-ci"],
    deterministic: true,
    requiresNetwork: false,
    requiresCredentials: false,
    folderRoots: ["tests/provider-contracts"]
  },
  {
    id: "integration",
    script: "test:integration",
    command: "vitest run --config vitest.config.node.ts tests/integration",
    runner: "vitest",
    purpose: "Exercises production seams such as plugin bridge to mediator and API contract routing.",
    environment: "node",
    cost: "moderate",
    cadence: ["pre-push", "full-ci"],
    deterministic: true,
    requiresNetwork: false,
    requiresCredentials: false,
    folderRoots: ["tests/integration"]
  },
  {
    id: "providers",
    script: "test:providers",
    command:
      "vitest run --config vitest.config.node.ts tests/provider-contracts tests/provider-adapters tests/platform tests/settings-management",
    runner: "vitest",
    purpose: "Runs deterministic provider, platform, and setup diagnostics coverage without live services.",
    environment: "node",
    cost: "moderate",
    cadence: ["pre-push", "full-ci"],
    deterministic: true,
    requiresNetwork: false,
    requiresCredentials: false,
    folderRoots: [
      "tests/provider-contracts",
      "tests/provider-adapters",
      "tests/platform",
      "tests/settings-management"
    ]
  },
  {
    id: "runtime",
    script: "test:runtime",
    command:
      "vitest run tests/app/figma-runtime-readiness.test.ts tests/app/figma-runtime-smoke.test.ts tests/app/figma-selected-node-codegen.test.ts tests/app/figma-import-preflight.test.ts tests/core/plugin-bridge.test.ts",
    runner: "vitest",
    purpose: "Covers Figma runtime simulation, packaged manifest readiness, and plugin bridge behavior.",
    environment: "jsdom",
    cost: "cheap",
    cadence: ["pre-push", "full-ci", "release"],
    deterministic: true,
    requiresNetwork: false,
    requiresCredentials: false,
    folderRoots: ["tests/app", "tests/core", "manifest.json"]
  },
  {
    id: "ui-rubric",
    script: "test:ui-rubric",
    command:
      "vitest run tests/ui/ui-rubric-evidence.test.ts tests/docs/ui-ux-grading-rubric.test.ts tests/ui/workflow-map-ui-alignment.test.tsx tests/ui/workflow-shell.test.tsx tests/ui/panels.test.tsx tests/ui/designer-polish.test.tsx tests/ui/visual-state-regression.test.tsx tests/ui/settings-progressive-disclosure.test.tsx tests/ui/codegen-progressive-disclosure.test.tsx tests/ui/async-action-guards.test.tsx",
    runner: "vitest",
    purpose:
      "Verifies every workflow view and shared UI surface has 5/5 rubric evidence metadata plus deterministic UI checks for the automatable floor.",
    environment: "jsdom",
    cost: "moderate",
    cadence: ["inner-loop", "pre-push", "full-ci"],
    deterministic: true,
    requiresNetwork: false,
    requiresCredentials: false,
    folderRoots: [
      "tests/ui",
      "tests/docs/ui-ux-grading-rubric.test.ts",
      "docs/ui-ux-grading-rubric.md"
    ]
  },
  {
    id: "visual-regression",
    script: "test:visual-regression",
    command: "vitest run tests/ui/visual-state-regression.test.tsx tests/visual-qa",
    runner: "vitest",
    purpose: "Protects UI visual states and Visual QA behavior from local regressions.",
    environment: "jsdom",
    cost: "moderate",
    cadence: ["pre-push", "full-ci"],
    deterministic: true,
    requiresNetwork: false,
    requiresCredentials: false,
    folderRoots: ["tests/ui", "tests/visual-qa"]
  },
  {
    id: "e2e",
    script: "test:e2e",
    command: "playwright test",
    runner: "playwright",
    purpose: "Runs the browser-level plugin UI harness across desktop and mobile browser projects.",
    environment: "browser",
    cost: "expensive",
    cadence: ["full-ci", "release"],
    deterministic: true,
    requiresNetwork: false,
    requiresCredentials: false,
    folderRoots: ["tests/e2e", "playwright.config.ts"]
  },
  {
    id: "dast-lite",
    script: "test:dast",
    command: "playwright test tests/e2e/security-dast.e2e.ts --project=chromium-desktop",
    runner: "playwright",
    purpose:
      "Runs deterministic browser DAST smoke against hostile provider content and unsafe plugin inputs.",
    environment: "browser",
    cost: "moderate",
    cadence: ["pre-push", "full-ci", "release"],
    deterministic: true,
    requiresNetwork: false,
    requiresCredentials: false,
    folderRoots: ["tests/e2e/security-dast.e2e.ts", "tests/e2e/plugin-ui-harness.html"]
  },
  {
    id: "provider-samples",
    script: "test:provider-samples",
    command: "vitest run --config vitest.config.node.ts tests/platform/provider-api-samples.test.ts",
    runner: "vitest",
    purpose: "Verifies sample/API profile coverage for cataloged providers.",
    environment: "node",
    cost: "cheap",
    cadence: ["inner-loop", "pre-push"],
    deterministic: true,
    requiresNetwork: false,
    requiresCredentials: false,
    folderRoots: ["tests/platform"]
  },
  {
    id: "provider-drift",
    script: "test:provider-drift",
    command: "vitest run --config vitest.config.node.ts tests/platform/provider-drift-checks.test.ts",
    runner: "vitest",
    purpose: "Checks deterministic provider drift-detection helpers and fixtures.",
    environment: "node",
    cost: "cheap",
    cadence: ["pre-push", "full-ci"],
    deterministic: true,
    requiresNetwork: false,
    requiresCredentials: false,
    folderRoots: ["tests/platform"]
  },
  {
    id: "provider-live-public",
    script: "test:provider-live:public",
    command: "node scripts/run-provider-live-tests.mjs public-read",
    runner: "node-script",
    purpose: "Runs opt-in unauthenticated public provider canaries for API drift signal.",
    environment: "live-provider",
    cost: "quota-sensitive",
    cadence: ["opt-in-live"],
    deterministic: false,
    requiresNetwork: true,
    requiresCredentials: false,
    folderRoots: ["tests/live-providers", "scripts/run-provider-live-tests.mjs"]
  },
  {
    id: "provider-live-sandbox",
    script: "test:provider-live:sandbox",
    command: "node scripts/run-provider-live-tests.mjs sandbox",
    runner: "node-script",
    purpose: "Runs opt-in credentialed sandbox provider probes for enterprise readiness.",
    environment: "live-provider",
    cost: "quota-sensitive",
    cadence: ["opt-in-live"],
    deterministic: false,
    requiresNetwork: true,
    requiresCredentials: true,
    folderRoots: ["tests/live-providers", "scripts/run-provider-live-tests.mjs"]
  },
  {
    id: "coverage",
    script: "test:coverage",
    command: "vitest run --coverage --exclude tests/performance/**",
    runner: "vitest",
    purpose: "Collects V8 coverage against production source with explicit thresholds.",
    environment: "jsdom",
    cost: "expensive",
    cadence: ["full-ci"],
    deterministic: true,
    requiresNetwork: false,
    requiresCredentials: false,
    folderRoots: ["tests", "vitest.config.ts"]
  },
  {
    id: "mutation-dry",
    script: "test:mutation:dry",
    command: "stryker run --dry-run",
    runner: "stryker",
    purpose: "Checks mutation-testing configuration without running the expensive mutation campaign.",
    environment: "node",
    cost: "moderate",
    cadence: ["pre-push"],
    deterministic: true,
    requiresNetwork: false,
    requiresCredentials: false,
    folderRoots: ["stryker.config.mjs"]
  },
  {
    id: "mutation",
    script: "test:mutation",
    command: "stryker run",
    runner: "stryker",
    purpose: "Runs mutation testing for high-risk pure logic and boundary helpers.",
    environment: "node",
    cost: "expensive",
    cadence: ["release"],
    deterministic: true,
    requiresNetwork: false,
    requiresCredentials: false,
    folderRoots: ["stryker.config.mjs"]
  },
  {
    id: "governance",
    script: "test:governance",
    command: "vitest run --config vitest.config.node.ts tests/meta tests/docs",
    runner: "vitest",
    purpose: "Keeps architecture, doctrine, documentation, and source-test obligations enforceable.",
    environment: "static-analysis",
    cost: "cheap",
    cadence: ["inner-loop", "pre-push", "full-ci"],
    deterministic: true,
    requiresNetwork: false,
    requiresCredentials: false,
    folderRoots: ["tests/meta", "tests/docs", "docs"]
  },
  {
    id: "typescript-diagnostics",
    script: "typecheck:diagnostics",
    command: "node scripts/check-typescript-diagnostics.mjs",
    runner: "node-script",
    purpose:
      "Runs cold TypeScript extended diagnostics with source-complexity hotspot hints and fails on excessive file, type, instantiation, memory, or check-time growth.",
    environment: "static-analysis",
    cost: "moderate",
    cadence: ["full-ci", "release"],
    deterministic: true,
    requiresNetwork: false,
    requiresCredentials: false,
    folderRoots: ["scripts/check-typescript-diagnostics.mjs", "tsconfig.json", "src", "apps", "packages"]
  },
  {
    id: "typescript-diagnostics-all",
    script: "typecheck:diagnostics:all",
    command: "node scripts/check-typescript-diagnostics.mjs --all-projects",
    runner: "node-script",
    purpose:
      "Runs cold TypeScript diagnostics for root, API, and contracts typecheck projects so compiler cost can be localized by lane.",
    environment: "static-analysis",
    cost: "moderate",
    cadence: ["release"],
    deterministic: true,
    requiresNetwork: false,
    requiresCredentials: false,
    folderRoots: [
      "scripts/check-typescript-diagnostics.mjs",
      "tsconfig.json",
      "apps/api/tsconfig.json",
      "packages/contracts/tsconfig.json"
    ]
  },
  {
    id: "performance",
    script: "test:performance",
    command: "vitest run tests/performance",
    runner: "vitest",
    purpose: "Measures p50/p95/p99 hot-path and workflow performance budgets.",
    environment: "jsdom",
    cost: "expensive",
    cadence: ["full-ci", "release"],
    deterministic: true,
    requiresNetwork: false,
    requiresCredentials: false,
    folderRoots: ["tests/performance"]
  },
  {
    id: "security-osv",
    script: "security:osv",
    command: "node scripts/run-osv-scanner.mjs",
    runner: "node-script",
    purpose: "Runs the OSV supply-chain advisory wrapper.",
    environment: "static-analysis",
    cost: "moderate",
    cadence: ["full-ci", "release"],
    deterministic: false,
    requiresNetwork: true,
    requiresCredentials: false,
    folderRoots: ["scripts/run-osv-scanner.mjs", "tests/security"]
  },
  {
    id: "security-socket",
    script: "security:socket",
    command: "node scripts/run-socket-scan.mjs",
    runner: "node-script",
    purpose: "Runs the opt-in Socket supply-chain scanner without spending quota by default.",
    environment: "static-analysis",
    cost: "quota-sensitive",
    cadence: ["opt-in-live"],
    deterministic: false,
    requiresNetwork: true,
    requiresCredentials: false,
    folderRoots: ["scripts/run-socket-scan.mjs", "tests/security"]
  },
  {
    id: "dependency-updates",
    script: "dependency:check",
    command: "node scripts/check-dependency-updates.mjs --workspace",
    runner: "node-script",
    purpose:
      "Audits dependency pinning and classifies update candidates before package or lockfile changes.",
    environment: "static-analysis",
    cost: "cheap",
    cadence: ["pre-push", "full-ci", "release"],
    deterministic: true,
    requiresNetwork: false,
    requiresCredentials: false,
    folderRoots: [
      "scripts/check-dependency-updates.mjs",
      "docs/dependency-update-governance.md",
      "package.json",
      "apps/api/package.json",
      "packages/contracts/package.json",
      "pnpm-workspace.yaml",
      "pnpm-lock.yaml"
    ]
  },
  {
    id: "figma-preflight",
    script: "figma:preflight",
    command: "node scripts/figma-import-preflight.mjs",
    runner: "node-script",
    purpose: "Inspects release artifacts and manifest fields before manual Figma import.",
    environment: "figma-runtime-fake",
    cost: "cheap",
    cadence: ["full-ci", "release"],
    deterministic: true,
    requiresNetwork: false,
    requiresCredentials: false,
    folderRoots: ["scripts/figma-import-preflight.mjs", "manifest.json"],
    releaseProfile: "release",
    disallowedProfiles: ["internal-wildcard-pilot"]
  }
] as const satisfies readonly TestHarnessLane[];

export interface VerificationSuite {
  readonly id: string;
  readonly script: string;
  readonly command: string;
  readonly lanes: readonly string[];
}

export const verificationSuites = [
  {
    id: "fast",
    script: "verify:fast",
    command: "pnpm typecheck && pnpm lint && pnpm test:providers",
    lanes: ["providers"]
  },
  {
    id: "providers",
    script: "verify:providers",
    command: "pnpm test:providers && pnpm lint:dependencies",
    lanes: ["providers"]
  },
  {
    id: "full",
    script: "verify:full",
    command:
      "pnpm typecheck && pnpm typecheck:diagnostics && pnpm lint && pnpm test && pnpm test:integration && pnpm test:coverage && pnpm test:performance && pnpm test:e2e && pnpm test:runtime && pnpm analyze:knip && pnpm react:doctor && pnpm security:osv && pnpm dependency:check && pnpm build && pnpm figma:preflight",
    lanes: [
      "default",
      "typescript-diagnostics",
      "integration",
      "coverage",
      "performance",
      "e2e",
      "runtime",
      "security-osv",
      "dependency-updates",
      "figma-preflight"
    ]
  },
  {
    id: "ci",
    script: "verify:ci",
    command: "pnpm verify:full",
    lanes: [
      "default",
      "typescript-diagnostics",
      "integration",
      "coverage",
      "performance",
      "e2e",
      "runtime",
      "security-osv",
      "dependency-updates",
      "figma-preflight"
    ]
  }
] as const satisfies readonly VerificationSuite[];
