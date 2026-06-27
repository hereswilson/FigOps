import { defineConfig } from "vitest/config";
import { figOpsPlugins, figOpsResolve, figOpsSetupFiles } from "./vitest.config.shared";

export default defineConfig({
  plugins: figOpsPlugins,
  resolve: figOpsResolve,
  test: {
    environment: "node",
    setupFiles: figOpsSetupFiles,
    globals: true
  }
});
