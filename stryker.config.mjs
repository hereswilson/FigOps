export default {
  packageManager: "pnpm",
  plugins: ["@stryker-mutator/vitest-runner"],
  testRunner: "vitest",
  coverageAnalysis: "perTest",
  cleanTempDir: "always",
  reporters: ["clear-text", "progress", "html"],
  mutate: [
    "src/core/errors/AppError.ts",
    "src/core/cache/StorageBackedCacheProvider.ts",
    "src/core/platform/ProviderProfile.ts",
    "src/modules/settings-management/Domain/ComponentMapFactory.ts",
    "src/modules/task-management/Domain/sanitizeRichText.ts",
    "src/modules/visual-qa/Domain/VisualDiff.ts",
    "src/modules/code-generation/Domain/DesignAst.ts"
  ],
  testFiles: [
    "tests/core/app-error.test.ts",
    "tests/core/cache.test.ts",
    "tests/resilience/fuzz-chaos.test.ts",
    "tests/settings-management/domain-value-objects.test.ts",
    "tests/settings-management/settings-panel-model.test.ts",
    "tests/task-management/task-management.test.ts",
    "tests/visual-qa/visual-qa.test.ts",
    "tests/code-generation/design-ast.test.ts"
  ],
  thresholds: {
    high: 85,
    low: 65,
    break: 55
  },
  vitest: {
    configFile: "vitest.config.ts",
    related: true
  }
};
