import { resolve } from "node:path";
import react from "@vitejs/plugin-react";

export const figOpsPlugins = [react()];

export const figOpsResolve = {
  alias: {
    "@app": resolve(__dirname, "src/app"),
    "@core": resolve(__dirname, "src/core"),
    "@figops/api": resolve(__dirname, "apps/api/src"),
    "@figops/contracts": resolve(__dirname, "packages/contracts/src/index.ts"),
    "@generated": resolve(__dirname, "src/generated"),
    "@modules": resolve(__dirname, "src/modules")
  }
};

export const figOpsSetupFiles = ["tests/setup.ts"];

export const figOpsCoverage = {
  provider: "v8" as const,
  reporter: ["text", "html", "json-summary"],
  reportsDirectory: "coverage",
  include: ["src/**/*.{ts,tsx}", "apps/api/src/**/*.ts", "packages/contracts/src/**/*.ts"],
  exclude: [
    "src/**/*.d.ts",
    "src/**/index.ts",
    "src/app/index.tsx",
    "src/app/plugin.ts",
    "src/app/ui.html",
    "src/**/*.css",
    "src/**/PublicAPI/messages.ts",
    "src/**/PublicAPI/index.ts"
  ],
  thresholds: {
    lines: 72,
    functions: 64,
    branches: 58,
    statements: 71
  }
};
