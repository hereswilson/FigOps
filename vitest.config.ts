import { defineConfig } from "vitest/config";
import { figOpsCoverage, figOpsPlugins, figOpsResolve, figOpsSetupFiles } from "./vitest.config.shared";

export default defineConfig({
  plugins: figOpsPlugins,
  resolve: figOpsResolve,
  test: {
    environment: "jsdom",
    fileParallelism: false,
    setupFiles: figOpsSetupFiles,
    globals: true,
    coverage: figOpsCoverage
  }
});
