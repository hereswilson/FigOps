import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { testHarnessLanes, verificationSuites } from "./test-harness-manifest";

const workspaceRoot = process.cwd();

const expectedLaneIds = [
  "default",
  "api",
  "backend",
  "contracts",
  "integration",
  "providers",
  "runtime",
  "ui-rubric",
  "visual-regression",
  "e2e",
  "dast-lite",
  "provider-samples",
  "provider-drift",
  "provider-live-public",
  "provider-live-sandbox",
  "coverage",
  "mutation-dry",
  "mutation",
  "governance",
  "typescript-diagnostics",
  "typescript-diagnostics-all",
  "performance",
  "security-osv",
  "security-socket",
  "dependency-updates",
  "figma-preflight"
] as const;

describe("test harness manifest", () => {
  it("keeps every high-value harness lane cataloged with executable metadata", () => {
    const ids = testHarnessLanes.map((lane) => lane.id).sort();

    expect(ids).toEqual([...expectedLaneIds].sort());

    testHarnessLanes.forEach((lane) => {
      expect(lane.purpose.trim(), `${lane.id} purpose`).not.toEqual("");
      expect(lane.script.trim(), `${lane.id} script`).not.toEqual("");
      expect(lane.command.trim(), `${lane.id} command`).not.toEqual("");
      expect(lane.runner, `${lane.id} runner`).toMatch(
        /^(vitest|playwright|node-script|stryker|static-tool)$/
      );
      expect(lane.environment, `${lane.id} environment`).toMatch(
        /^(node|jsdom|browser|figma-runtime-fake|cloudflare-worker|live-provider|static-analysis)$/
      );
      expect(lane.cost, `${lane.id} cost`).toMatch(/^(cheap|moderate|expensive|quota-sensitive)$/);
      expect(lane.cadence.length, `${lane.id} cadence`).toBeGreaterThan(0);
      expect(lane.folderRoots.length, `${lane.id} folder roots`).toBeGreaterThan(0);
      expect(lane.deterministic, `${lane.id} deterministic`).toEqual(expect.any(Boolean));
      expect(lane.requiresNetwork, `${lane.id} network`).toEqual(expect.any(Boolean));
      expect(lane.requiresCredentials, `${lane.id} credentials`).toEqual(expect.any(Boolean));

      lane.folderRoots.forEach((path) => {
        expect(pathExists(path), `${lane.id} missing harness root ${path}`).toBe(true);
      });
    });
  });

  it("keeps manifest commands aligned with package scripts", () => {
    const packageJson = JSON.parse(readWorkspaceFile("package.json")) as {
      readonly scripts: Record<string, string>;
    };

    testHarnessLanes.forEach((lane) => {
      expect(packageJson.scripts[lane.script], `${lane.id} package script`).toBe(lane.command);
    });

    verificationSuites.forEach((suite) => {
      expect(packageJson.scripts[suite.script], `${suite.id} verification suite`).toBe(
        suite.command
      );
    });
  });

  it("runs non-DOM Vitest lanes through the Node config", () => {
    testHarnessLanes
      .filter((lane) => lane.runner === "vitest")
      .filter((lane) =>
        ["node", "cloudflare-worker", "static-analysis"].includes(lane.environment)
      )
      .forEach((lane) => {
        expect(lane.command, `${lane.id} should use the Node Vitest config`).toContain(
          "--config vitest.config.node.ts"
        );
      });
  });

  it("keeps Vitest lane environments aligned with their explicit config", () => {
    const misalignedLanes = testHarnessLanes
      .filter((lane) => lane.runner === "vitest")
      .flatMap((lane) => {
        const expectedEnvironments = lane.command.includes("--config vitest.config.node.ts")
          ? ["node", "cloudflare-worker", "static-analysis"]
          : ["jsdom", "figma-runtime-fake"];

        if (expectedEnvironments.includes(lane.environment)) {
          return [];
        }

        return [
          `${lane.id} uses ${lane.command.includes("--config vitest.config.node.ts") ? "Node" : "default"} Vitest config but declares ${lane.environment}`
        ];
      });

    expect(misalignedLanes).toEqual([]);
  });

  it("keeps the integration lane cataloged as a Node-config Vitest lane", () => {
    const integrationLane = testHarnessLanes.find((lane) => lane.id === "integration");

    expect(integrationLane?.command).toContain("--config vitest.config.node.ts");
    expect(integrationLane?.environment).toBe("node");
  });

  it("keeps the oversized task-management harness split by concern", () => {
    [
      "tests/task-management/task-management-core.test.ts",
      "tests/task-management/task-management-source-control.test.ts",
      "tests/task-management/task-management-issue-trackers.test.ts",
      "tests/task-management/task-management-provider-writes.test.ts",
      "tests/task-management/task-management-figma-canvas.test.ts"
    ].forEach((path) => {
      expect(pathExists(path), `missing split task-management test file ${path}`).toBe(true);
    });

    expect(pathExists("tests/task-management/task-management.test.ts")).toBe(false);

    const oversizedSplitFiles = [
      "tests/task-management/task-management-core.test.ts",
      "tests/task-management/task-management-source-control.test.ts",
      "tests/task-management/task-management-issue-trackers.test.ts",
      "tests/task-management/task-management-provider-writes.test.ts",
      "tests/task-management/task-management-figma-canvas.test.ts"
    ].flatMap((path) => {
      const lineCount = readWorkspaceFile(path).split(/\r?\n/).length;
      return lineCount > 1_200 ? [`${path} has ${lineCount} lines`] : [];
    });

    expect(oversizedSplitFiles).toEqual([]);
  });

  it("keeps live and quota-sensitive lanes outside the default and full verification paths", () => {
    const packageJson = JSON.parse(readWorkspaceFile("package.json")) as {
      readonly scripts: Record<string, string>;
    };
    const defaultScript = packageJson.scripts["test"];
    const fullScript = packageJson.scripts["verify:full"];

    testHarnessLanes
      .filter(
        (lane) =>
          (lane.cadence as readonly string[]).includes("opt-in-live") ||
          lane.cost === "quota-sensitive"
      )
      .forEach((lane) => {
        expect(defaultScript, `${lane.id} should not run in default test`).not.toContain(
          lane.script
        );
        expect(fullScript, `${lane.id} should not run in verify:full`).not.toContain(lane.script);
      });

    expect(defaultScript).toContain("--exclude tests/performance/**");
    expect(defaultScript).toContain("--exclude tests/integration/**");
    expect(defaultScript).toContain("--exclude tests/live-providers/**");
  });

  it("keeps Figma release preflight bound to the release profile", () => {
    const packageJson = JSON.parse(readWorkspaceFile("package.json")) as {
      readonly scripts: Record<string, string>;
    };
    const releaseEvidenceScript = readWorkspaceFile("scripts/write-release-evidence.mjs");
    const figmaPreflightLane = testHarnessLanes.find((lane) => lane.id === "figma-preflight") as
      | (typeof testHarnessLanes)[number] & {
          readonly releaseProfile?: string;
          readonly disallowedProfiles?: readonly string[];
        }
      | undefined;

    expect(figmaPreflightLane?.releaseProfile).toBe("release");
    expect(figmaPreflightLane?.disallowedProfiles ?? []).toContain("internal-wildcard-pilot");
    expect(figmaPreflightLane?.command).toBe("node scripts/figma-import-preflight.mjs");
    expect(figmaPreflightLane?.command).not.toContain("--profile");
    expect(packageJson.scripts["figma:preflight"]).toBe(figmaPreflightLane?.command);
    expect(packageJson.scripts["figma:preflight"]).not.toContain("--profile");
    expect(packageJson.scripts["figma:preflight"]).not.toContain("internal-wildcard-pilot");
    expect(packageJson.scripts["verify:full"]).toContain("pnpm figma:preflight");
    expect(packageJson.scripts["verify:full"]).not.toContain("internal-wildcard-pilot");
    expect(releaseEvidenceScript).toContain('script: "figma:preflight"');
    expect(releaseEvidenceScript).toContain('command: "pnpm figma:preflight"');
    expect(releaseEvidenceScript).not.toContain("pnpm figma:preflight --profile");
  });

  it("documents the hierarchy in testing governance", () => {
    const doc = readWorkspaceFile("docs/testing-governance.md");

    [
      "Test Harness Manifest",
      "environment",
      "cost",
      "cadence",
      "deterministic",
      "requiresNetwork",
      "requiresCredentials",
      "quota-sensitive",
      "opt-in-live",
      "Node Vitest config",
      "verification suite"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });

    ["releaseProfile", "disallowedProfiles", "internal-wildcard-pilot"].forEach((term) => {
      expect(doc).toContain(term);
    });
  });
});

const readWorkspaceFile = (path: string): string =>
  readFileSync(join(workspaceRoot, ...path.split("/")), "utf8");

const pathExists = (path: string): boolean => existsSync(join(workspaceRoot, ...path.split("/")));
