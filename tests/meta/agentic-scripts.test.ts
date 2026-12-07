import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("agentic harness scripts", () => {
  it.each([
    "src/core/security/TrustedContent.ts",
    "src/core/errors/AppError.ts",
    "src/core/messaging/Mediator.ts",
    "src/core/http/ProviderHttp.ts",
    "src/core/cache/CacheProvider.ts",
    "src/app/queryErrorEvents.ts",
    "packages/contracts/src/validation.ts"
  ])("selects behavioral verification for shared source %s", (file) => {
    const result = JSON.parse(runNodeScript("scripts/select-test-lanes.mjs", [
      "--files", file, "--json"
    ])) as { scripts: string[]; reasons: Record<string, string[]> };

    expect(result.scripts).toContain("test");
    expect(result.reasons.test).toContain(file);
  });

  it.each([false, true])("records unavailable OSV execution as blocked (throws: %s)", async (throws) => {
    const { collectCommandResults, buildReleaseEvidence, evaluateReleaseEvidenceClaim } = await import(
      "../../scripts/write-release-evidence.mjs"
    );
    const results = collectCommandResults({
      commandRunner: (command) => {
        if (command.script === "security:osv") {
          if (throws) throw Object.assign(new Error("OSV scanner unavailable."), { status: 2 });
          return { exitCode: 2 };
        }
        return { exitCode: 0 };
      },
      now: () => new Date("2026-06-09T12:00:00.000Z")
    });
    const evidence = buildReleaseEvidence({ commandResults: results });

    expect(evidence.commands.find((command) => command.script === "security:osv")).toMatchObject({
      status: "blocked", exitCode: 2
    });
    expect(evaluateReleaseEvidenceClaim(evidence, { claim: "public-figma-community-release" }).blockers)
      .toContain("Command security:osv is blocked.");
  });

  it.each(["blocked", "skipped"])("does not certify %s OSV evidence as scanned", async (status) => {
    const { buildReleaseEvidence, evaluateReleaseEvidenceClaim } = await import(
      "../../scripts/write-release-evidence.mjs"
    );
    const evidence = buildReleaseEvidence({
      commandResults: [{ script: "security:osv", status, exitCode: 0 }]
    });
    expect(evaluateReleaseEvidenceClaim(evidence, { claim: "public-figma-community-release" }).blockers)
      .toContain("Command security:osv is blocked.");
  });

  it("preserves the actual imported preflight command and profile", () => {
    const cwd = makeTempDir();
    const resultPath = join(cwd, "results.json");
    const command = "pnpm figma:preflight --profile internal-wildcard-pilot";
    writeFileSync(resultPath, JSON.stringify([
      { ...passedCommand("figma:preflight"), command, profile: "internal-wildcard-pilot" }
    ]));

    try {
      const result = JSON.parse(runNodeScript("scripts/write-release-evidence.mjs", [
        "--record-results", resultPath, "--json"
      ], { cwd })) as { commands: { script: string; command: string; profile?: string }[] };

      expect(result.commands.find((row) => row.script === "figma:preflight")).toMatchObject({
        command, profile: "internal-wildcard-pilot"
      });
    } finally {
      rmSync(cwd, { force: true, recursive: true });
    }
  });

  it.each([
    { command: "pnpm figma:preflight --profile internal-wildcard-pilot" },
    { command: "pnpm figma:preflight", profile: "internal-wildcard-pilot" },
    { command: "node scripts/figma-import-preflight.mjs --profile internal-wildcard-pilot" }
  ])("blocks non-release preflight evidence %j", async (recorded) => {
    const { buildReleaseEvidence, evaluateReleaseEvidenceClaim } = await import(
      "../../scripts/write-release-evidence.mjs"
    );
    const evidence = buildReleaseEvidence({
      commandResults: [{ ...passedCommand("figma:preflight"), ...recorded }]
    });
    const evaluation = evaluateReleaseEvidenceClaim(evidence, { claim: "local-development-demo" });

    expect(evaluation.blockers).toContain("Command figma:preflight did not use the release command/profile.");
  });

  it.each([
    "apps/api/src/Presentation/ApiRouter.ts",
    "apps/api/migrations/0001_backend_state.sql",
    "apps/api/wrangler.toml",
    "packages/contracts/package.json",
    "packages/shared/src/index.ts"
  ])("invalidates backend claim evidence after %s changes", async (file) => {
    const { evaluateReleaseEvidenceClaim } = await import("../../scripts/write-release-evidence.mjs") as {
      evaluateReleaseEvidenceClaim: (evidence: unknown, options: {
        claim: string; evidenceRoot: string; sourceRoot: string;
      }) => { ready: boolean; blockers: readonly string[] };
    };
    const cwd = makeTempDir();
    const sourcePath = join(cwd, file);
    mkdirSync(resolve(sourcePath, ".."), { recursive: true });
    writeFileSync(sourcePath, "fixture");
    const before = new Date("2026-06-09T11:00:00.000Z");
    const after = new Date("2026-06-09T12:05:00.000Z");
    utimesSync(sourcePath, before, before);
    mkdirSync(join(cwd, "docs"), { recursive: true });
    writeFileSync(join(cwd, "docs", "release-evidence-ledger.md"), "Fixture reviews only.");
    const evidence = {
      commands: [directPassedCommand("test:backend")],
      artifactProvenance: ["dist/manifest.json", "dist/plugin.js", "dist/ui.html"].map(validArtifactProvenance),
      manualEvidence: [
        directPassedManualEvidence("known-limitations-review", validKnownLimitationsNotes()),
        directPassedManualEvidence("deployed-backend-smoke",
          "deployed Worker/API endpoint; configured bindings; CORS; health route; version/build identity; basic failure envelope"),
        directPassedManualEvidence("backend-tenant-security-review",
          "tenant isolation; auth/session handling; secret custody; OAuth/webhook boundaries; rate limiting; audit records; redaction; data retention"),
        directPassedManualEvidence("backend-ha-sla-review",
          "deployment topology; incident response; monitoring/alerting; backup/restore; load evidence; operational ownership")
      ]
    };
    const options = { claim: "backend-enabled-enterprise-release", evidenceRoot: cwd, sourceRoot: cwd };

    try {
      expect(evaluateReleaseEvidenceClaim(evidence, options).blockers).toEqual([]);
      utimesSync(sourcePath, after, after);
      const evaluation = evaluateReleaseEvidenceClaim(evidence, options);

      expect(evaluation.ready).toBe(false);
      expect(evaluation.blockers).toContain(
        `Command test:backend is stale; newest package input ${file} is newer than command evidence.`
      );
      expect(evaluation.blockers).toContain(
        `Manual evidence deployed-backend-smoke is stale; newest package input ${file} is newer than manual evidence.`
      );
    } finally {
      rmSync(cwd, { force: true, recursive: true });
    }
  });

  it("selects test lanes from changed files with deterministic JSON output", () => {
    const output = runNodeScript("scripts/select-test-lanes.mjs", [
      "--files",
      "src/modules/task-management/Domain/TaskPorts.ts",
      "src/app/WorkflowShell.tsx",
      "docs/testing-governance.md",
      "--json"
    ]);
    const result = JSON.parse(output) as {
      readonly lanes: readonly string[];
      readonly scripts: readonly string[];
      readonly reasons: Record<string, readonly string[]>;
    };

    expect(result.lanes).toEqual(
      expect.arrayContaining(["domain", "contract", "ui", "governance"])
    );
    expect(result.scripts).toEqual(
      expect.arrayContaining(["test:governance", "test:runtime"])
    );
    expect(result.reasons["test:governance"]).toContain("docs/testing-governance.md");
  });

  it("selects governance verification when root agent instructions change", () => {
    const output = runNodeScript("scripts/select-test-lanes.mjs", [
      "--files",
      "AGENTS.md",
      "--json"
    ]);
    const result = JSON.parse(output) as {
      readonly lanes: readonly string[];
      readonly scripts: readonly string[];
      readonly reasons: Record<string, readonly string[]>;
    };

    expect(result.lanes).toContain("governance");
    expect(result.scripts).toContain("test:governance");
    expect(result.reasons["test:governance"]).toContain("AGENTS.md");
  });

  it("selects provider verification when provider adapters change", () => {
    const output = runNodeScript("scripts/select-test-lanes.mjs", [
      "--files",
      "src/modules/task-management/Infrastructure/LinearTrackerAdapter.ts",
      "tests/provider-adapters/provider-rollout.test.ts",
      "--json"
    ]);
    const result = JSON.parse(output) as {
      readonly lanes: readonly string[];
      readonly scripts: readonly string[];
      readonly reasons: Record<string, readonly string[]>;
    };

    expect(result.lanes).toContain("providers");
    expect(result.scripts).toContain("test:providers");
    expect(result.reasons["test:providers"]).toEqual(
      expect.arrayContaining([
        "src/modules/task-management/Infrastructure/LinearTrackerAdapter.ts",
        "tests/provider-adapters/provider-rollout.test.ts"
      ])
    );
  });

  it("selects backend verification when API, contracts, migrations, or plugin backend client files change", () => {
    const output = runNodeScript("scripts/select-test-lanes.mjs", [
      "--files",
      "apps/api/src/Presentation/ApiRouter.ts",
      "apps/api/migrations/0001_backend_state.sql",
      "packages/contracts/src/api.ts",
      "src/app/backend/PluginBackendClient.ts",
      "--json"
    ]);
    const result = JSON.parse(output) as {
      readonly lanes: readonly string[];
      readonly scripts: readonly string[];
      readonly reasons: Record<string, readonly string[]>;
    };

    expect(result.lanes).toEqual(expect.arrayContaining(["backend", "contract", "runtime"]));
    expect(result.scripts).toContain("test:backend");
    expect(result.reasons["test:backend"]).toEqual(
      expect.arrayContaining([
        "apps/api/src/Presentation/ApiRouter.ts",
        "apps/api/migrations/0001_backend_state.sql",
        "packages/contracts/src/api.ts",
        "src/app/backend/PluginBackendClient.ts"
      ])
    );
  });

  it("checks documentation links in dry-run mode without requiring network", () => {
    const output = runNodeScript("scripts/check-doc-links.mjs", [
      "--file",
      "docs/test-evidence-registry.md",
      "--json"
    ]);
    const result = JSON.parse(output) as {
      readonly mode: "dry" | "live";
      readonly checked: number;
      readonly skippedExternal: number;
      readonly findings: readonly unknown[];
    };

    expect(result.mode).toBe("dry");
    expect(result.checked).toBeGreaterThan(10);
    expect(result.skippedExternal).toBeGreaterThan(10);
    expect(result.findings).toEqual([]);
  });

  it("builds a release evidence ledger without running live commands by default", () => {
    const output = runNodeScript("scripts/write-release-evidence.mjs", ["--json"]);
    const result = JSON.parse(output) as {
      readonly generatedAt: string;
      readonly mode: string;
      readonly artifactProvenance: readonly {
        readonly path: string;
        readonly status: string;
        readonly sha256?: string;
        readonly sizeBytes?: number;
        readonly timestamp?: string;
      }[];
      readonly commands: readonly {
        readonly script: string;
        readonly status: string;
        readonly timestamp: string;
      }[];
      readonly manualItems: readonly string[];
      readonly deferredItems: readonly string[];
    };

    expect(result.generatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(result.mode).toBe("planned");
    expect(result.commands.map((command) => command.script)).toEqual(
      expect.arrayContaining([
        "typecheck",
        "lint",
        "test:governance",
        "test:backend",
        "dependency:check",
        "test:e2e",
        "build",
        "figma:preflight",
        "test:provider-live:public",
        "test:provider-live:sandbox"
      ])
    );
    expect(result.commands.every((command) => command.status === "planned")).toBe(true);
    expect(result.commands.every((command) => command.timestamp === "pending")).toBe(true);
    expect(result.artifactProvenance.map((artifact) => artifact.path)).toEqual([
      "dist/manifest.json",
      "dist/plugin.js",
      "dist/ui.html"
    ]);
    expect(
      result.artifactProvenance.every((artifact) =>
        ["present", "missing"].includes(artifact.status)
      )
    ).toBe(true);
    expect(result.manualItems).toContain("Manual Figma Desktop import checklist");
    expect(result.deferredItems).toContain("Credentialed live provider checks");
  });

  it("keeps markdown release evidence dry by default", () => {
    const cwd = makeTempDir();

    try {
      const output = runNodeScript("scripts/write-release-evidence.mjs", [], { cwd });

      expect(output).toContain("# Generated Release Evidence");
      expect(output).toContain("## Artifact Provenance");
      expect(output).toContain(
        "| artifact | status | sha256 | size bytes | timestamp | freshness | newest input | newest input timestamp |"
      );
      expect(output).toContain(
        "| dist/manifest.json | missing | pending | pending | pending | unknown | pending | pending |"
      );
      expect(output).toContain("| typecheck | `pnpm typecheck` | planned | pending |");
      expect(output).toContain("| test:e2e | `pnpm test:e2e` | planned | pending |");
      expect(output).toContain(
        "| test:provider-live:public | `pnpm test:provider-live:public` | planned | pending |"
      );
      expect(output).toContain(
        "| test:provider-live:sandbox | `node scripts/run-provider-live-tests.mjs sandbox --json` | planned | pending |"
      );
      expect(existsSync(join(cwd, "reports", "release-evidence.md"))).toBe(false);
    } finally {
      rmSync(cwd, { force: true, recursive: true });
    }
  });

  it("prints a safe manual evidence JSON template for release reviewers", () => {
    const output = runNodeScript("scripts/write-release-evidence.mjs", [
      "--manual-template",
      "--json"
    ]);
    const result = JSON.parse(output) as {
      readonly manualEvidence: readonly {
        readonly id: string;
        readonly status: string;
        readonly timestamp: string;
        readonly evidence: string;
        readonly notes: string;
        readonly requiredFields: readonly string[];
      }[];
    };

    expect(result.manualEvidence.map((item) => item.id)).toEqual(
      expect.arrayContaining([
        "desktop-import",
        "web-published-import",
        "dev-mode-codegen",
        "plugin-data-relaunch",
        "provider-sandbox-review",
        "designer-walkthrough-review",
        "deployed-backend-smoke"
      ])
    );
    expect(result.manualEvidence.every((item) => item.status === "pending")).toBe(true);
    expect(result.manualEvidence.every((item) => item.timestamp === "YYYY-MM-DDTHH:mm:ss.sssZ")).toBe(
      true
    );
    expect(result.manualEvidence.every((item) => item.evidence === "docs/or/reports/path.md")).toBe(
      true
    );
    expect(result.manualEvidence.every((item) => item.notes.includes("No secrets"))).toBe(true);
    expect(
      result.manualEvidence.every((item) =>
        ["tester", "date", "environment", "artifact reference", "scope", "deferrals"].every(
          (field) => item.requiredFields.includes(field)
        )
      )
    ).toBe(true);

    const designerWalkthrough = result.manualEvidence.find(
      (item) => item.id === "designer-walkthrough-review"
    );
    const knownLimitations = result.manualEvidence.find(
      (item) => item.id === "known-limitations-review"
    );

    expect(knownLimitations?.requiredFields).toEqual(
      expect.arrayContaining([
        "runtime evidence",
        "provider scope",
        "backend boundary status",
        "security notes",
        "deferred testing docs"
      ])
    );
    expect(designerWalkthrough?.notes).toContain("Connect provider");
    expect(designerWalkthrough?.notes).toContain("Verify build or record QA decision");
    expect(designerWalkthrough?.requiredFields).toEqual(
      expect.arrayContaining([
        "activation milestone",
        "observed activation path status",
        "value signal understood",
        "expected action",
        "actual action",
        "task completion",
        "critical confusion",
        "where am I",
        "how did I get here",
        "what do I click next",
        "what does this do"
      ])
    );
  });

  it("records release artifact hashes, sizes, and timestamps when dist artifacts exist", async () => {
    const cwd = makeTempDir();
    const dist = join(cwd, "dist");
    mkdirSync(dist, { recursive: true });
    writeFileSync(join(dist, "manifest.json"), "{\"name\":\"FigOps\"}", "utf8");
    writeFileSync(join(dist, "plugin.js"), "figma.showUI(__html__);", "utf8");
    writeFileSync(join(dist, "ui.html"), "<main id=\"root\"></main>", "utf8");

    const { buildReleaseEvidence } = (await import("../../scripts/write-release-evidence.mjs")) as {
      readonly buildReleaseEvidence: (options: {
        readonly generatedAt?: string;
        readonly artifactRoot?: string;
      }) => {
        readonly artifactProvenance: readonly {
          readonly path: string;
          readonly status: string;
          readonly sha256?: string;
          readonly sizeBytes?: number;
          readonly timestamp?: string;
          readonly freshnessStatus?: string;
        }[];
      };
    };

    try {
      const evidence = buildReleaseEvidence({
        artifactRoot: cwd,
        generatedAt: "2026-06-09T12:00:00.000Z"
      });

      expect(evidence.artifactProvenance).toHaveLength(3);
      evidence.artifactProvenance.forEach((artifact) => {
        expect(artifact.status).toBe("present");
        expect(artifact.sha256).toMatch(/^[a-f0-9]{64}$/);
        expect(artifact.sizeBytes).toBeGreaterThan(0);
        expect(artifact.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T/);
        expect(["fresh", "stale", "unknown"]).toContain(artifact.freshnessStatus);
      });
    } finally {
      rmSync(cwd, { force: true, recursive: true });
    }
  });

  it("fails strict release artifact evidence when package artifacts are older than package inputs", () => {
    const cwd = makeTempDir();
    writePackageArtifacts(cwd);
    mkdirSync(join(cwd, "src", "app"), { recursive: true });
    writeFileSync(join(cwd, "src", "app", "ChangedWorkflow.ts"), "export const changed = true;\n");

    const artifactTime = new Date("2026-06-09T12:00:00.000Z");
    const sourceTime = new Date("2026-06-09T12:05:00.000Z");
    ["manifest.json", "plugin.js", "ui.html"].forEach((artifactName) => {
      utimesSync(join(cwd, "dist", artifactName), artifactTime, artifactTime);
    });
    utimesSync(join(cwd, "src", "app", "ChangedWorkflow.ts"), sourceTime, sourceTime);

    try {
      expect(() =>
        runNodeScript(
          "scripts/write-release-evidence.mjs",
          ["--require-artifacts", "--artifact-root", cwd, "--json"],
          { cwd }
        )
      ).toThrow(/Stale release artifacts/);
    } finally {
      rmSync(cwd, { force: true, recursive: true });
    }
  });

  it("fails strict release artifact evidence when package artifacts are missing", () => {
    const cwd = makeTempDir();

    try {
      expect(() =>
        runNodeScript(
          "scripts/write-release-evidence.mjs",
          ["--require-artifacts", "--json"],
          { cwd }
        )
      ).toThrow(/Missing required release artifacts/);
    } finally {
      rmSync(cwd, { force: true, recursive: true });
    }
  });

  it("fails strict release artifact evidence when package artifacts exceed size budgets", () => {
    const cwd = makeTempDir();
    const dist = join(cwd, "dist");
    mkdirSync(dist, { recursive: true });
    writeFileSync(join(dist, "manifest.json"), "{\"name\":\"FigOps\"}", "utf8");
    writeFileSync(join(dist, "plugin.js"), "figma.showUI(__html__);", "utf8");
    writeFileSync(join(dist, "ui.html"), `<main>${"x".repeat(700_000)}</main>`, "utf8");

    try {
      expect(() =>
        runNodeScript(
          "scripts/write-release-evidence.mjs",
          ["--require-artifacts", "--json"],
          { cwd }
        )
      ).toThrow(/Artifact dist\/ui.html exceeds size budget/);
    } finally {
      rmSync(cwd, { force: true, recursive: true });
    }
  });

  it("passes strict release artifact evidence when every package artifact exists", () => {
    const cwd = makeTempDir();
    const dist = join(cwd, "dist");
    mkdirSync(dist, { recursive: true });
    writeFileSync(join(dist, "manifest.json"), "{\"name\":\"FigOps\"}", "utf8");
    writeFileSync(join(dist, "plugin.js"), "figma.showUI(__html__);", "utf8");
    writeFileSync(join(dist, "ui.html"), "<main id=\"root\"></main>", "utf8");

    try {
      const output = runNodeScript(
        "scripts/write-release-evidence.mjs",
        ["--require-artifacts", "--json"],
        { cwd }
      );
      const result = JSON.parse(output) as {
        readonly artifactProvenance: readonly {
          readonly path: string;
          readonly status: string;
          readonly sha256?: string;
          readonly sizeBytes?: number;
          readonly timestamp?: string;
        }[];
      };

      expect(result.artifactProvenance).toHaveLength(3);
      expect(result.artifactProvenance.every((artifact) => artifact.status === "present")).toBe(
        true
      );
      result.artifactProvenance.forEach((artifact) => {
        expect(artifact.sha256).toMatch(/^[a-f0-9]{64}$/);
        expect(artifact.sizeBytes).toBeGreaterThan(0);
        expect(artifact.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T/);
      });
    } finally {
      rmSync(cwd, { force: true, recursive: true });
    }
  });

  it("blocks local demo release claims when required manual runtime evidence is not recorded", async () => {
    const cwd = makeTempDir();
    writePackageArtifacts(cwd);
    const { buildReleaseEvidence, evaluateReleaseEvidenceClaim } = (await import(
      "../../scripts/write-release-evidence.mjs"
    )) as {
      readonly buildReleaseEvidence: (options: {
        readonly artifactRoot?: string;
        readonly commandResults?: readonly {
          readonly script: string;
          readonly exitCode?: number;
          readonly timestamp?: string;
        }[];
      }) => unknown;
      readonly evaluateReleaseEvidenceClaim: (
        evidence: unknown,
        options: { readonly claim: "local-development-demo" }
      ) => {
        readonly ready: boolean;
        readonly blockers: readonly string[];
      };
    };

    try {
      const evidence = buildReleaseEvidence({
        artifactRoot: cwd,
        commandResults: [
          passedCommand("build"),
          passedCommand("figma:preflight"),
          passedCommand("test:runtime")
        ]
      });
      const result = evaluateReleaseEvidenceClaim(evidence, {
        claim: "local-development-demo"
      });

      expect(result.ready).toBe(false);
      expect(result.blockers).toEqual(
        expect.arrayContaining([
          "Manual evidence desktop-import is not passed.",
          "Manual evidence selected-node-codegen is not passed.",
          "Manual evidence clientstorage-reopen is not passed."
        ])
      );
    } finally {
      rmSync(cwd, { force: true, recursive: true });
    }
  });

  it("allows local demo release claims only when commands, artifacts, and scoped manual evidence pass", async () => {
    const cwd = makeTempDir();
    writePackageArtifacts(cwd);
    const { buildReleaseEvidence, evaluateReleaseEvidenceClaim } = (await import(
      "../../scripts/write-release-evidence.mjs"
    )) as {
      readonly buildReleaseEvidence: (options: {
        readonly artifactRoot?: string;
        readonly commandResults?: readonly {
          readonly script: string;
          readonly exitCode?: number;
          readonly timestamp?: string;
        }[];
        readonly manualEvidence?: readonly {
          readonly id: string;
          readonly status: string;
          readonly evidence: string;
          readonly timestamp?: string;
        }[];
      }) => unknown;
      readonly evaluateReleaseEvidenceClaim: (
        evidence: unknown,
        options: { readonly claim: "local-development-demo" }
      ) => {
        readonly ready: boolean;
        readonly blockers: readonly string[];
        readonly allowedWording: string;
      };
    };

    try {
      const evidence = buildReleaseEvidence({
        artifactRoot: cwd,
        commandResults: [
          passedCommand("build"),
          passedCommand("figma:preflight"),
          passedCommand("test:runtime")
        ],
        manualEvidence: [
          passedManualEvidence("desktop-import"),
          passedManualEvidence("selected-node-codegen"),
          passedManualEvidence("clientstorage-reopen"),
          passedManualEvidence("workflow-chrome-desktop-zero-state")
        ]
      });
      const result = evaluateReleaseEvidenceClaim(evidence, {
        claim: "local-development-demo"
      });

      expect(result).toMatchObject({
        allowedWording:
          "Local Figma Desktop development demo has scoped evidence after current workflow chrome evidence is recorded.",
        blockers: [],
        ready: true
      });
    } finally {
      rmSync(cwd, { force: true, recursive: true });
    }
  });

  it("blocks local demo release claims when package command evidence predates release artifacts", async () => {
    const cwd = makeTempDir();
    writePackageArtifacts(cwd);
    const olderCommandTime = "2026-06-09T12:00:00.000Z";
    const newerArtifactTime = new Date("2026-06-09T12:05:00.000Z");
    utimesSync(join(cwd, "dist", "ui.html"), newerArtifactTime, newerArtifactTime);

    const { buildReleaseEvidence, evaluateReleaseEvidenceClaim } = (await import(
      "../../scripts/write-release-evidence.mjs"
    )) as {
      readonly buildReleaseEvidence: (options: {
        readonly artifactRoot?: string;
        readonly commandResults?: readonly {
          readonly script: string;
          readonly exitCode?: number;
          readonly timestamp?: string;
        }[];
        readonly manualEvidence?: readonly {
          readonly id: string;
          readonly status: string;
          readonly evidence: string;
          readonly timestamp?: string;
          readonly notes?: string;
        }[];
      }) => unknown;
      readonly evaluateReleaseEvidenceClaim: (
        evidence: unknown,
        options: { readonly claim: "local-development-demo" }
      ) => {
        readonly ready: boolean;
        readonly blockers: readonly string[];
      };
    };

    try {
      const evidence = buildReleaseEvidence({
        artifactRoot: cwd,
        commandResults: [
          { ...passedCommand("build"), timestamp: olderCommandTime },
          { ...passedCommand("figma:preflight"), timestamp: olderCommandTime },
          { ...passedCommand("test:runtime"), timestamp: olderCommandTime }
        ],
        manualEvidence: [
          passedManualEvidenceAt("desktop-import", "2026-06-09T12:06:00.000Z"),
          passedManualEvidenceAt("selected-node-codegen", "2026-06-09T12:06:00.000Z"),
          passedManualEvidenceAt("clientstorage-reopen", "2026-06-09T12:06:00.000Z"),
          passedManualEvidenceAt(
            "workflow-chrome-desktop-zero-state",
            "2026-06-09T12:06:00.000Z"
          )
        ]
      });
      const result = evaluateReleaseEvidenceClaim(evidence, {
        claim: "local-development-demo"
      });

      expect(result.ready).toBe(false);
      expect(result.blockers).toEqual(
        expect.arrayContaining([
          "Command build is stale; newest release artifact dist/ui.html is newer than command evidence.",
          "Command figma:preflight is stale; newest release artifact dist/ui.html is newer than command evidence."
        ])
      );
      expect(result.blockers).not.toContain(
        "Command test:runtime is stale; newest release artifact dist/ui.html is newer than command evidence."
      );
    } finally {
      rmSync(cwd, { force: true, recursive: true });
    }
  });

  it("blocks local demo release claims when manual Figma evidence predates release artifacts", async () => {
    const cwd = makeTempDir();
    writePackageArtifacts(cwd);
    const newerArtifactTime = new Date("2026-06-09T12:05:00.000Z");
    utimesSync(join(cwd, "dist", "ui.html"), newerArtifactTime, newerArtifactTime);

    const { buildReleaseEvidence, evaluateReleaseEvidenceClaim } = (await import(
      "../../scripts/write-release-evidence.mjs"
    )) as {
      readonly buildReleaseEvidence: (options: {
        readonly artifactRoot?: string;
        readonly commandResults?: readonly {
          readonly script: string;
          readonly exitCode?: number;
          readonly timestamp?: string;
        }[];
        readonly manualEvidence?: readonly {
          readonly id: string;
          readonly status: string;
          readonly evidence: string;
          readonly timestamp?: string;
          readonly notes?: string;
        }[];
      }) => unknown;
      readonly evaluateReleaseEvidenceClaim: (
        evidence: unknown,
        options: { readonly claim: "local-development-demo" }
      ) => {
        readonly ready: boolean;
        readonly blockers: readonly string[];
      };
    };

    try {
      const evidence = buildReleaseEvidence({
        artifactRoot: cwd,
        commandResults: [
          { ...passedCommand("build"), timestamp: "2026-06-09T12:06:00.000Z" },
          { ...passedCommand("figma:preflight"), timestamp: "2026-06-09T12:06:00.000Z" },
          passedCommand("test:runtime")
        ],
        manualEvidence: [
          passedManualEvidence("desktop-import"),
          passedManualEvidence("selected-node-codegen"),
          passedManualEvidence("clientstorage-reopen"),
          passedManualEvidence("workflow-chrome-desktop-zero-state")
        ]
      });
      const result = evaluateReleaseEvidenceClaim(evidence, {
        claim: "local-development-demo"
      });

      expect(result.ready).toBe(false);
      expect(result.blockers).toEqual(
        expect.arrayContaining([
          "Manual evidence desktop-import is stale; newest release artifact dist/ui.html is newer than manual evidence.",
          "Manual evidence selected-node-codegen is stale; newest release artifact dist/ui.html is newer than manual evidence.",
          "Manual evidence clientstorage-reopen is stale; newest release artifact dist/ui.html is newer than manual evidence.",
          "Manual evidence workflow-chrome-desktop-zero-state is stale; newest release artifact dist/ui.html is newer than manual evidence."
        ])
      );
    } finally {
      rmSync(cwd, { force: true, recursive: true });
    }
  });

  it("blocks local demo release claims when current workflow chrome runtime evidence is missing", async () => {
    const cwd = makeTempDir();
    writePackageArtifacts(cwd);
    const { buildReleaseEvidence, evaluateReleaseEvidenceClaim } = (await import(
      "../../scripts/write-release-evidence.mjs"
    )) as {
      readonly buildReleaseEvidence: (options: {
        readonly artifactRoot?: string;
        readonly commandResults?: readonly {
          readonly script: string;
          readonly exitCode?: number;
          readonly timestamp?: string;
        }[];
        readonly manualEvidence?: readonly {
          readonly id: string;
          readonly status: string;
          readonly evidence: string;
          readonly timestamp?: string;
        }[];
      }) => unknown;
      readonly evaluateReleaseEvidenceClaim: (
        evidence: unknown,
        options: { readonly claim: "local-development-demo" }
      ) => {
        readonly ready: boolean;
        readonly blockers: readonly string[];
      };
    };

    try {
      const evidence = buildReleaseEvidence({
        artifactRoot: cwd,
        commandResults: [
          passedCommand("build"),
          passedCommand("figma:preflight"),
          passedCommand("test:runtime")
        ],
        manualEvidence: [
          passedManualEvidence("desktop-import"),
          passedManualEvidence("selected-node-codegen"),
          passedManualEvidence("clientstorage-reopen")
        ]
      });
      const result = evaluateReleaseEvidenceClaim(evidence, {
        claim: "local-development-demo"
      });

      expect(result.ready).toBe(false);
      expect(result.blockers).toContain(
        "Manual evidence workflow-chrome-desktop-zero-state is not passed."
      );
    } finally {
      rmSync(cwd, { force: true, recursive: true });
    }
  });

  it("blocks passed required commands that lack valid ISO timestamps", async () => {
    const cwd = makeTempDir();
    writePackageArtifacts(cwd);
    const { buildReleaseEvidence } = (await import(
      "../../scripts/write-release-evidence.mjs"
    )) as {
      readonly buildReleaseEvidence: (options: {
        readonly artifactRoot?: string;
        readonly commandResults?: readonly {
          readonly script: string;
          readonly status?: string;
          readonly exitCode?: number;
          readonly timestamp?: string;
        }[];
        readonly manualEvidence?: readonly {
          readonly id: string;
          readonly status: string;
          readonly evidence: string;
          readonly timestamp: string;
        }[];
      }) => unknown;
    };

    try {
      expect(() =>
        buildReleaseEvidence({
          artifactRoot: cwd,
          commandResults: [
            { script: "build", status: "pass" },
            { script: "figma:preflight", status: "pass", timestamp: "2026-06-09" },
            passedCommand("test:runtime")
          ],
          manualEvidence: [
            passedManualEvidence("desktop-import"),
            passedManualEvidence("selected-node-codegen"),
            passedManualEvidence("clientstorage-reopen")
          ]
        })
      ).toThrow(/Invalid command evidence: Command build has no timestamp/);
    } finally {
      rmSync(cwd, { force: true, recursive: true });
    }
  });

  it("blocks required manual evidence that lacks an artifact or timestamp", async () => {
    const cwd = makeTempDir();
    writePackageArtifacts(cwd);
    const { buildReleaseEvidence } = (await import(
      "../../scripts/write-release-evidence.mjs"
    )) as {
      readonly buildReleaseEvidence: (options: {
        readonly artifactRoot?: string;
        readonly commandResults?: readonly {
          readonly script: string;
          readonly exitCode?: number;
          readonly timestamp?: string;
        }[];
        readonly manualEvidence?: readonly {
          readonly id: string;
          readonly status: string;
          readonly evidence?: string;
          readonly timestamp?: string;
        }[];
      }) => unknown;
    };

    try {
      expect(() =>
        buildReleaseEvidence({
          artifactRoot: cwd,
          commandResults: [
            passedCommand("build"),
            passedCommand("figma:preflight"),
            passedCommand("test:runtime")
          ],
          manualEvidence: [
            { id: "desktop-import", status: "pass" },
            {
              id: "selected-node-codegen",
              evidence: "pending",
              status: "pass",
              timestamp: "2026-06-09T12:00:00.000Z"
            },
            {
              id: "clientstorage-reopen",
              evidence: "docs/manual-figma-runtime-verification.md#clientstorage-reopen",
              status: "pass"
            }
          ]
        })
      ).toThrow(/Manual evidence desktop-import has no evidence artifact/);
    } finally {
      rmSync(cwd, { force: true, recursive: true });
    }
  });

  it("blocks passed manual evidence that uses placeholder or non-ISO timestamps", async () => {
    const cwd = makeTempDir();
    writePackageArtifacts(cwd);
    const { buildReleaseEvidence } = (await import(
      "../../scripts/write-release-evidence.mjs"
    )) as {
      readonly buildReleaseEvidence: (options: {
        readonly artifactRoot?: string;
        readonly commandResults?: readonly {
          readonly script: string;
          readonly exitCode?: number;
          readonly timestamp?: string;
        }[];
        readonly manualEvidence?: readonly {
          readonly id: string;
          readonly status: string;
          readonly evidence: string;
          readonly timestamp: string;
        }[];
      }) => unknown;
    };

    try {
      expect(() =>
        buildReleaseEvidence({
          artifactRoot: cwd,
          commandResults: [
            passedCommand("build"),
            passedCommand("figma:preflight"),
            passedCommand("test:runtime")
          ],
          manualEvidence: [
            {
              id: "desktop-import",
              evidence: "docs/manual-figma-runtime-verification.md",
              status: "pass",
              timestamp: "YYYY-MM-DDTHH:mm:ss.sssZ"
            },
            {
              id: "selected-node-codegen",
              evidence: "docs/manual-figma-runtime-verification.md",
              status: "pass",
              timestamp: "2026-06-09"
            },
            passedManualEvidence("clientstorage-reopen")
          ]
        })
      ).toThrow(/Manual evidence desktop-import has invalid timestamp YYYY-MM-DDTHH:mm:ss.sssZ/);
    } finally {
      rmSync(cwd, { force: true, recursive: true });
    }
  });

  it("blocks passed manual evidence when referenced local artifacts are missing", async () => {
    const cwd = makeTempDir();
    writePackageArtifacts(cwd);
    const { buildReleaseEvidence, evaluateReleaseEvidenceClaim } = (await import(
      "../../scripts/write-release-evidence.mjs"
    )) as {
      readonly buildReleaseEvidence: (options: {
        readonly artifactRoot?: string;
        readonly commandResults?: readonly {
          readonly script: string;
          readonly exitCode?: number;
          readonly timestamp?: string;
        }[];
        readonly manualEvidence?: readonly {
          readonly id: string;
          readonly status: string;
          readonly evidence: string;
          readonly timestamp: string;
        }[];
      }) => unknown;
      readonly evaluateReleaseEvidenceClaim: (
        evidence: unknown,
        options: { readonly claim: "local-development-demo"; readonly evidenceRoot?: string }
      ) => {
        readonly blockers: readonly string[];
        readonly ready: boolean;
      };
    };

    try {
      const evidence = buildReleaseEvidence({
        artifactRoot: cwd,
        commandResults: [
          passedCommand("build"),
          passedCommand("figma:preflight"),
          passedCommand("test:runtime")
        ],
        manualEvidence: [
          {
            ...passedManualEvidence("desktop-import"),
            evidence: "docs/missing-release-evidence.md#desktop-import"
          },
          passedManualEvidence("selected-node-codegen"),
          passedManualEvidence("clientstorage-reopen")
        ]
      });
      const result = evaluateReleaseEvidenceClaim(evidence, {
        claim: "local-development-demo",
        evidenceRoot: cwd
      });

      expect(result.ready).toBe(false);
      expect(result.blockers).toContain(
        "Manual evidence desktop-import references missing local artifact docs/missing-release-evidence.md."
      );
    } finally {
      rmSync(cwd, { force: true, recursive: true });
    }
  });

  it("blocks recorded manual evidence with missing local artifacts before rendering a ledger", () => {
    const cwd = makeTempDir();
    const evidenceRoot = join(cwd, "evidence-root");
    mkdirSync(evidenceRoot, { recursive: true });
    const manualPath = join(cwd, "manual-results.json");
    writeFileSync(
      manualPath,
      JSON.stringify({
        manualEvidence: [
          {
            ...passedManualEvidence("desktop-import"),
            evidence: "reports/missing-desktop-import.md"
          }
        ]
      })
    );

    try {
      expect(() =>
        runNodeScript("scripts/write-release-evidence.mjs", [
          "--manual-results",
          manualPath,
          "--evidence-root",
          evidenceRoot,
          "--json"
        ])
      ).toThrow(
        /Invalid manual evidence: Manual evidence desktop-import references missing local artifact reports\/missing-desktop-import.md/
      );
    } finally {
      rmSync(cwd, { force: true, recursive: true });
    }
  });

  it("blocks local manual evidence paths that escape the evidence root", async () => {
    const cwd = makeTempDir();
    writePackageArtifacts(cwd);
    const evidenceRoot = join(cwd, "evidence-root");
    mkdirSync(join(evidenceRoot, "docs"), { recursive: true });
    writeFileSync(join(cwd, "outside-evidence.md"), "# Outside evidence\n", "utf8");
    const { buildReleaseEvidence, evaluateReleaseEvidenceClaim } = (await import(
      "../../scripts/write-release-evidence.mjs"
    )) as {
      readonly buildReleaseEvidence: (options: {
        readonly artifactRoot?: string;
        readonly commandResults?: readonly {
          readonly script: string;
          readonly exitCode?: number;
          readonly timestamp?: string;
        }[];
        readonly manualEvidence?: readonly {
          readonly id: string;
          readonly status: string;
          readonly evidence: string;
          readonly timestamp: string;
        }[];
      }) => unknown;
      readonly evaluateReleaseEvidenceClaim: (
        evidence: unknown,
        options: { readonly claim: "local-development-demo"; readonly evidenceRoot?: string }
      ) => {
        readonly blockers: readonly string[];
        readonly ready: boolean;
      };
    };

    try {
      const evidence = buildReleaseEvidence({
        artifactRoot: cwd,
        commandResults: [
          passedCommand("build"),
          passedCommand("figma:preflight"),
          passedCommand("test:runtime")
        ],
        manualEvidence: [
          {
            ...passedManualEvidence("desktop-import"),
            evidence: "docs/../../outside-evidence.md"
          },
          {
            ...passedManualEvidence("selected-node-codegen"),
            evidence: "https://evidence.example.test/selected-node-codegen"
          },
          {
            ...passedManualEvidence("clientstorage-reopen"),
            evidence: "https://evidence.example.test/clientstorage-reopen"
          }
        ]
      });
      const result = evaluateReleaseEvidenceClaim(evidence, {
        claim: "local-development-demo",
        evidenceRoot
      });

      expect(result.ready).toBe(false);
      expect(result.blockers).toContain(
        "Manual evidence desktop-import references local artifact outside evidence root docs/../../outside-evidence.md."
      );
    } finally {
      rmSync(cwd, { force: true, recursive: true });
    }
  });

  it("blocks local manual evidence references that resolve to directories", async () => {
    const cwd = makeTempDir();
    writePackageArtifacts(cwd);
    const evidenceRoot = join(cwd, "evidence-root");
    mkdirSync(join(evidenceRoot, "reports", "desktop-import"), { recursive: true });
    const { buildReleaseEvidence, evaluateReleaseEvidenceClaim } = (await import(
      "../../scripts/write-release-evidence.mjs"
    )) as {
      readonly buildReleaseEvidence: (options: {
        readonly artifactRoot?: string;
        readonly commandResults?: readonly {
          readonly script: string;
          readonly exitCode?: number;
          readonly timestamp?: string;
        }[];
        readonly manualEvidence?: readonly {
          readonly id: string;
          readonly status: string;
          readonly evidence: string;
          readonly timestamp: string;
        }[];
      }) => unknown;
      readonly evaluateReleaseEvidenceClaim: (
        evidence: unknown,
        options: { readonly claim: "local-development-demo"; readonly evidenceRoot?: string }
      ) => {
        readonly blockers: readonly string[];
        readonly ready: boolean;
      };
    };

    try {
      const evidence = buildReleaseEvidence({
        artifactRoot: cwd,
        commandResults: [
          passedCommand("build"),
          passedCommand("figma:preflight"),
          passedCommand("test:runtime")
        ],
        manualEvidence: [
          {
            ...passedManualEvidence("desktop-import"),
            evidence: "reports/desktop-import"
          },
          {
            ...passedManualEvidence("selected-node-codegen"),
            evidence: "https://evidence.example.test/selected-node-codegen"
          },
          {
            ...passedManualEvidence("clientstorage-reopen"),
            evidence: "https://evidence.example.test/clientstorage-reopen"
          }
        ]
      });
      const result = evaluateReleaseEvidenceClaim(evidence, {
        claim: "local-development-demo",
        evidenceRoot
      });

      expect(result.ready).toBe(false);
      expect(result.blockers).toContain(
        "Manual evidence desktop-import references local artifact that is not a file reports/desktop-import."
      );
    } finally {
      rmSync(cwd, { force: true, recursive: true });
    }
  });

  it("allows passed manual evidence to reference external artifacts", async () => {
    const cwd = makeTempDir();
    writePackageArtifacts(cwd);
    const { buildReleaseEvidence, evaluateReleaseEvidenceClaim } = (await import(
      "../../scripts/write-release-evidence.mjs"
    )) as {
      readonly buildReleaseEvidence: (options: {
        readonly artifactRoot?: string;
        readonly commandResults?: readonly {
          readonly script: string;
          readonly exitCode?: number;
          readonly timestamp?: string;
        }[];
        readonly manualEvidence?: readonly {
          readonly id: string;
          readonly status: string;
          readonly evidence: string;
          readonly timestamp: string;
        }[];
      }) => unknown;
      readonly evaluateReleaseEvidenceClaim: (
        evidence: unknown,
        options: { readonly claim: "local-development-demo"; readonly evidenceRoot?: string }
      ) => {
        readonly blockers: readonly string[];
        readonly ready: boolean;
      };
    };

    try {
      const evidence = buildReleaseEvidence({
        artifactRoot: cwd,
        commandResults: [
          passedCommand("build"),
          passedCommand("figma:preflight"),
          passedCommand("test:runtime")
        ],
        manualEvidence: [
          {
            ...passedManualEvidence("desktop-import"),
            evidence: "https://evidence.example.test/docs/desktop-import-review.md"
          },
          {
            ...passedManualEvidence("selected-node-codegen"),
            evidence: "https://evidence.example.test/reports/selected-node-codegen.md"
          },
          {
            ...passedManualEvidence("clientstorage-reopen"),
            evidence: "https://evidence.example.test/dist/clientstorage-reopen.md"
          },
          {
            ...passedManualEvidence("workflow-chrome-desktop-zero-state"),
            evidence: "https://evidence.example.test/reports/workflow-chrome-desktop-zero-state.md"
          }
        ]
      });
      const result = evaluateReleaseEvidenceClaim(evidence, {
        claim: "local-development-demo",
        evidenceRoot: cwd
      });

      expect(result).toMatchObject({
        blockers: [],
        ready: true
      });
    } finally {
      rmSync(cwd, { force: true, recursive: true });
    }
  });

  it("blocks passed manual evidence that references unsafe external artifact URLs", async () => {
    const cwd = makeTempDir();
    writePackageArtifacts(cwd);
    const { buildReleaseEvidence } = (await import(
      "../../scripts/write-release-evidence.mjs"
    )) as {
      readonly buildReleaseEvidence: (options: {
        readonly artifactRoot?: string;
        readonly commandResults?: readonly {
          readonly script: string;
          readonly exitCode?: number;
          readonly timestamp?: string;
        }[];
        readonly manualEvidence?: readonly {
          readonly id: string;
          readonly status: string;
          readonly evidence: string;
          readonly timestamp: string;
        }[];
      }) => unknown;
    };

    try {
      expect(() =>
        buildReleaseEvidence({
          artifactRoot: cwd,
          commandResults: [
            passedCommand("build"),
            passedCommand("figma:preflight"),
            passedCommand("test:runtime")
          ],
          manualEvidence: [
            {
              ...passedManualEvidence("desktop-import"),
              evidence: "ftp://evidence.example.test/review.md"
            },
            {
              ...passedManualEvidence("selected-node-codegen"),
              evidence: "blob:https://evidence.example.test/review"
            },
            {
              ...passedManualEvidence("clientstorage-reopen"),
              evidence: "https://user:password@example.test/credentialed"
            }
          ]
        })
      ).toThrow(/Manual evidence desktop-import references untrusted artifact URL ftp:\/\/evidence\.example\.test\/review\.md/);
    } finally {
      rmSync(cwd, { force: true, recursive: true });
    }
  });

  it("redacts secrets from manual evidence before JSON or markdown release output", async () => {
    const { buildReleaseEvidence, renderReleaseEvidenceMarkdown } = (await import(
      "../../scripts/write-release-evidence.mjs"
    )) as {
      readonly buildReleaseEvidence: (options: {
        readonly manualEvidence?: readonly {
          readonly id: string;
          readonly status: string;
          readonly evidence?: string;
          readonly timestamp?: string;
          readonly notes?: string;
        }[];
      }) => {
        readonly generatedAt: string;
        readonly mode: string;
        readonly commands: readonly unknown[];
        readonly artifactProvenance: readonly unknown[];
        readonly manualItems: readonly string[];
        readonly manualEvidence: readonly {
          readonly id: string;
          readonly evidence?: string;
          readonly notes?: string;
        }[];
        readonly deferredItems: readonly string[];
      };
      readonly renderReleaseEvidenceMarkdown: (evidence: {
        readonly generatedAt: string;
        readonly mode: string;
        readonly commands: readonly unknown[];
        readonly artifactProvenance: readonly unknown[];
        readonly manualItems: readonly string[];
        readonly manualEvidence: readonly unknown[];
        readonly deferredItems: readonly string[];
      }) => string;
    };
    const evidence = buildReleaseEvidence({
      manualEvidence: [
        {
          id: "desktop-import",
          evidence:
            "https://user:password@example.test/runtime?sig=signed-secret&token=manual-token",
          notes:
            "Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.secret.signature and ghp_SECRETSECRETSECRET",
          status: "pending",
          timestamp: "2026-06-09T12:00:00.000Z"
        }
      ]
    });
    const serialized = JSON.stringify(evidence.manualEvidence);
    const releaseEvidenceText = [renderReleaseEvidenceMarkdown(evidence)].join("");

    [
      "password@example",
      "signed-secret",
      "manual-token",
      "eyJhbGciOiJIUzI1NiJ9.secret.signature",
      "ghp_SECRETSECRETSECRET"
    ].forEach((secret) => {
      expect(serialized).not.toContain(secret);
      expect(releaseEvidenceText).not.toContain(secret);
    });
    expect(serialized).toContain("[redacted]");
    expect(releaseEvidenceText).toContain("[redacted]");
  });

  it("redacts secrets from recorded command notes before release output", async () => {
    const { buildReleaseEvidence, renderReleaseEvidenceMarkdown } = (await import(
      "../../scripts/write-release-evidence.mjs"
    )) as {
      readonly buildReleaseEvidence: (options: {
        readonly commandResults?: readonly {
          readonly script: string;
          readonly status: string;
          readonly timestamp: string;
          readonly notes: string;
        }[];
      }) => {
        readonly generatedAt: string;
        readonly mode: string;
        readonly commands: readonly {
          readonly notes?: string;
        }[];
        readonly artifactProvenance: readonly unknown[];
        readonly manualItems: readonly string[];
        readonly manualEvidence: readonly unknown[];
        readonly deferredItems: readonly string[];
      };
      readonly renderReleaseEvidenceMarkdown: (evidence: {
        readonly generatedAt: string;
        readonly mode: string;
        readonly commands: readonly unknown[];
        readonly artifactProvenance: readonly unknown[];
        readonly manualItems: readonly string[];
        readonly manualEvidence: readonly unknown[];
        readonly deferredItems: readonly string[];
      }) => string;
    };
    const evidence = buildReleaseEvidence({
      commandResults: [
        {
          notes:
            "Failed with Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.secret.signature and token=command-secret",
          script: "typecheck",
          status: "pass",
          timestamp: "2026-06-09T12:00:00.000Z"
        }
      ]
    });
    const serialized = JSON.stringify(evidence.commands);
    const releaseEvidenceText = [renderReleaseEvidenceMarkdown(evidence)].join("");

    ["eyJhbGciOiJIUzI1NiJ9.secret.signature", "command-secret"].forEach((secret) => {
      expect(serialized).not.toContain(secret);
      expect(releaseEvidenceText).not.toContain(secret);
    });
    expect(serialized).toContain("[redacted]");
    expect(releaseEvidenceText).toContain("[redacted]");
  });

  it("redacts secrets when rendering direct release evidence markdown", async () => {
    const { renderReleaseEvidenceMarkdown } = (await import(
      "../../scripts/write-release-evidence.mjs"
    )) as {
      readonly renderReleaseEvidenceMarkdown: (evidence: {
        readonly generatedAt: string;
        readonly mode: string;
        readonly commands: readonly unknown[];
        readonly artifactProvenance: readonly unknown[];
        readonly manualItems: readonly string[];
        readonly manualEvidence: readonly unknown[];
        readonly deferredItems: readonly string[];
      }) => string;
    };

    const releaseEvidenceText = [
      renderReleaseEvidenceMarkdown({
        generatedAt: "2026-06-09T12:00:00.000Z?token=generated-secret",
        mode: "direct api_key=mode-secret",
        commands: [
          {
            command: "pnpm test",
            notes:
              "Failed with Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.secret.signature and token=command-secret",
            script: "test",
            status: "fail",
            timestamp: "2026-06-09T12:00:00.000Z"
          }
        ],
        artifactProvenance: [
          {
            path: "dist/plugin.js",
            sha256: "ee16721e7a9ac3e7b0e431453158eb6d17228a3ae22c5aaf59d042528d824d51",
            sizeBytes: 535062,
            status: "present",
            timestamp: "2026-06-09T12:00:00.000Z"
          }
        ],
        manualItems: ["Manual check token=manual-item-secret"],
        manualEvidence: [
          {
            evidence:
              "https://user:password@example.test/runtime?sig=signed-secret&token=manual-token",
            id: "desktop-import",
            notes: "Authorization: Basic abc123 and ghp_SECRETSECRETSECRET",
            status: "pass",
            timestamp: "2026-06-09T12:00:00.000Z"
          }
        ],
        deferredItems: ["Deferred api_key=deferred-secret"]
      })
    ].join("");

    [
      "eyJhbGciOiJIUzI1NiJ9.secret.signature",
      "command-secret",
      "manual-item-secret",
      "password",
      "signed-secret",
      "manual-token",
      "abc123",
      "ghp_SECRETSECRETSECRET",
      "deferred-secret",
      "generated-secret",
      "mode-secret"
    ].forEach((secret) => {
      expect(releaseEvidenceText).not.toContain(secret);
    });
    expect(releaseEvidenceText).toContain("[redacted]");
  });

  it("prevents markdown row and list injection when rendering direct release evidence", async () => {
    const { renderReleaseEvidenceMarkdown } = (await import(
      "../../scripts/write-release-evidence.mjs"
    )) as {
      readonly renderReleaseEvidenceMarkdown: (evidence: {
        readonly generatedAt: string;
        readonly mode: string;
        readonly commands: readonly unknown[];
        readonly artifactProvenance: readonly unknown[];
        readonly manualItems: readonly string[];
        readonly manualEvidence: readonly unknown[];
        readonly deferredItems: readonly string[];
      }) => string;
    };

    const releaseEvidenceText = [
      renderReleaseEvidenceMarkdown({
        generatedAt: "2026-06-09T12:00:00.000Z\n## Forged Heading",
        mode: "direct\n- forged mode bullet",
        commands: [
          {
            command: "pnpm test\npnpm publish",
            notes: "real note\n| forged command | pass | fake |",
            script: "test\nforged-script",
            status: "fail",
            timestamp: "2026-06-09T12:00:00.000Z"
          }
        ],
        artifactProvenance: [
          {
            path: "dist/plugin.js\n- forged artifact bullet",
            sha256: "ee16721e7a9ac3e7b0e431453158eb6d17228a3ae22c5aaf59d042528d824d51",
            sizeBytes: 535062,
            status: "present",
            timestamp: "2026-06-09T12:00:00.000Z"
          }
        ],
        manualItems: ["Manual check\n- forged manual item"],
        manualEvidence: [
          {
            evidence: "docs/review.md\n| forged manual | pass |",
            id: "desktop-import\nforged-id",
            notes: "safe note\n- forged note bullet",
            status: "pass",
            timestamp: "2026-06-09T12:00:00.000Z"
          }
        ],
        deferredItems: ["Deferred item\n- forged deferred bullet"]
      })
    ].join("");

    expect(releaseEvidenceText).not.toContain("\n## Forged Heading");
    expect(releaseEvidenceText).not.toContain("\n- forged");
    expect(releaseEvidenceText).not.toContain("\n| forged");
    expect(releaseEvidenceText).toContain("Forged Heading");
  });

  it("extracts scoped manual runtime evidence from the checked-in Figma runtime ledger", async () => {
    const { readRecordedManualEvidence } = (await import(
      "../../scripts/write-release-evidence.mjs"
    )) as {
      readonly readRecordedManualEvidence: (path: string) => readonly {
        readonly id: string;
        readonly status: string;
        readonly evidence: string;
        readonly timestamp?: string;
      }[];
    };

    const manualEvidence = readRecordedManualEvidence(
      "docs/figma-runtime-release-evidence.md"
    );

    expect(manualEvidence).toContainEqual(
      expect.objectContaining({
        evidence: expect.stringContaining(
          "docs/manual-figma-runtime-verification.md 2026-06-09 Figma Desktop Current Package Runtime Rerun"
        ),
        id: "desktop-import",
        status: "passed",
        timestamp: "2026-06-09T18:27:06.403Z"
      })
    );
    expect(manualEvidence).toContainEqual(
      expect.objectContaining({
        id: "selected-node-codegen",
        status: "passed",
        timestamp: "2026-06-09T18:27:06.403Z"
      })
    );
    expect(manualEvidence).toContainEqual(
      expect.objectContaining({
        id: "clientstorage-reopen",
        status: "passed",
        timestamp: "2026-06-09T18:27:06.403Z"
      })
    );
    expect(manualEvidence).toContainEqual(
      expect.objectContaining({
        id: "web-published-import",
        status: "pending"
      })
    );
  });

  it("allows CLI local demo claim assertions when the checked-in runtime ledger has scoped Desktop workflow chrome evidence", () => {
    const cwd = makeTempDir();
    writePackageArtifacts(cwd);
    const resultsPath = join(cwd, "release-results.json");
    writeFileSync(
      resultsPath,
      JSON.stringify({
        commands: [
          passedCommand("build"),
          passedCommand("figma:preflight"),
          passedCommand("test:runtime")
        ]
      })
    );

    try {
      const output = runNodeScript("scripts/write-release-evidence.mjs", [
        "--record-results",
        resultsPath,
        "--manual-results",
        join(repositoryRoot, "docs", "figma-runtime-release-evidence.md"),
        "--artifact-root",
        cwd,
        "--require-artifacts",
        "--assert-claim",
        "local-development-demo",
        "--json"
      ]);
      const result = JSON.parse(output) as {
        readonly claimEvaluation: {
          readonly blockers: readonly string[];
          readonly ready: boolean;
        };
      };

      expect(result.claimEvaluation).toMatchObject({
        blockers: [],
        ready: true
      });
    } finally {
      rmSync(cwd, { force: true, recursive: true });
    }
  });

  it("blocks release claim assertions when passed command evidence is older than package inputs", () => {
    const cwd = makeTempDir();
    writePackageArtifacts(cwd);
    mkdirSync(join(cwd, "src", "app"), { recursive: true });
    writeFileSync(join(cwd, "src", "app", "ChangedWorkflow.ts"), "export const changed = true;\n");

    const commandTime = new Date("2026-06-09T12:00:00.000Z");
    const sourceTime = new Date("2026-06-09T12:05:00.000Z");
    const artifactTime = new Date("2026-06-09T12:10:00.000Z");
    utimesSync(join(cwd, "src", "app", "ChangedWorkflow.ts"), sourceTime, sourceTime);
    ["manifest.json", "plugin.js", "ui.html"].forEach((artifactName) => {
      utimesSync(join(cwd, "dist", artifactName), artifactTime, artifactTime);
    });

    const resultsPath = join(cwd, "release-results.json");
    writeFileSync(
      resultsPath,
      JSON.stringify({
        commands: [
          { ...passedCommand("build"), timestamp: commandTime.toISOString() },
          { ...passedCommand("figma:preflight"), timestamp: commandTime.toISOString() },
          { ...passedCommand("test:runtime"), timestamp: commandTime.toISOString() }
        ]
      })
    );

    try {
      expect(() =>
        runNodeScript("scripts/write-release-evidence.mjs", [
          "--record-results",
          resultsPath,
          "--manual-results",
          join(repositoryRoot, "docs", "figma-runtime-release-evidence.md"),
          "--artifact-root",
          cwd,
          "--require-artifacts",
          "--assert-claim",
          "local-development-demo",
          "--json"
        ])
      ).toThrow(/Command build is stale; newest package input src\/app\/ChangedWorkflow.ts/);
    } finally {
      rmSync(cwd, { force: true, recursive: true });
    }
  });

  it("blocks release claim assertions when passed manual evidence is older than package inputs", () => {
    const cwd = makeTempDir();
    writePackageArtifacts(cwd);
    mkdirSync(join(cwd, "src", "app"), { recursive: true });
    mkdirSync(join(cwd, "reports"), { recursive: true });
    writeFileSync(join(cwd, "src", "app", "ChangedWorkflow.ts"), "export const changed = true;\n");
    writeFileSync(join(cwd, "reports", "desktop-import.md"), "# Desktop import\n", "utf8");
    writeFileSync(join(cwd, "reports", "selected-node-codegen.md"), "# Codegen\n", "utf8");
    writeFileSync(join(cwd, "reports", "clientstorage-reopen.md"), "# Reopen\n", "utf8");

    const manualTime = new Date("2026-06-09T12:00:00.000Z");
    const sourceTime = new Date("2026-06-09T12:05:00.000Z");
    const freshTime = new Date("2026-06-09T12:10:00.000Z");
    utimesSync(join(cwd, "src", "app", "ChangedWorkflow.ts"), sourceTime, sourceTime);
    ["manifest.json", "plugin.js", "ui.html"].forEach((artifactName) => {
      utimesSync(join(cwd, "dist", artifactName), freshTime, freshTime);
    });

    const resultsPath = join(cwd, "release-results.json");
    const manualPath = join(cwd, "manual-results.json");
    writeFileSync(
      resultsPath,
      JSON.stringify({
        commands: [
          { ...passedCommand("build"), timestamp: freshTime.toISOString() },
          { ...passedCommand("figma:preflight"), timestamp: freshTime.toISOString() },
          { ...passedCommand("test:runtime"), timestamp: freshTime.toISOString() }
        ]
      })
    );
    writeFileSync(
      manualPath,
      JSON.stringify({
        manualEvidence: [
          {
            ...passedManualEvidence("desktop-import"),
            evidence: "reports/desktop-import.md",
            timestamp: manualTime.toISOString()
          },
          {
            ...passedManualEvidence("selected-node-codegen"),
            evidence: "reports/selected-node-codegen.md",
            timestamp: freshTime.toISOString()
          },
          {
            ...passedManualEvidence("clientstorage-reopen"),
            evidence: "reports/clientstorage-reopen.md",
            timestamp: freshTime.toISOString()
          }
        ]
      })
    );

    try {
      expect(() =>
        runNodeScript("scripts/write-release-evidence.mjs", [
          "--record-results",
          resultsPath,
          "--manual-results",
          manualPath,
          "--artifact-root",
          cwd,
          "--evidence-root",
          cwd,
          "--require-artifacts",
          "--assert-claim",
          "local-development-demo",
          "--json"
        ])
      ).toThrow(/Manual evidence desktop-import is stale; newest package input src\/app\/ChangedWorkflow.ts/);
    } finally {
      rmSync(cwd, { force: true, recursive: true });
    }
  });

  it("lets CLI claim assertions validate local manual evidence against an explicit evidence root", () => {
    const cwd = makeTempDir();
    writePackageArtifacts(cwd);
    const evidenceRoot = join(cwd, "evidence-root");
    mkdirSync(join(evidenceRoot, "reports"), { recursive: true });
    writeFileSync(join(evidenceRoot, "reports", "desktop-import.md"), "# Desktop import\n", "utf8");
    writeFileSync(join(evidenceRoot, "reports", "selected-node-codegen.md"), "# Codegen\n", "utf8");
    writeFileSync(join(evidenceRoot, "reports", "clientstorage-reopen.md"), "# Reopen\n", "utf8");
    writeFileSync(
      join(evidenceRoot, "reports", "workflow-chrome-desktop-zero-state.md"),
      "# Desktop workflow chrome\n",
      "utf8"
    );
    const resultsPath = join(cwd, "release-results.json");
    const manualPath = join(cwd, "manual-results.json");
    writeFileSync(
      resultsPath,
      JSON.stringify({
        commands: [
          passedCommand("build"),
          passedCommand("figma:preflight"),
          passedCommand("test:runtime")
        ]
      })
    );
    writeFileSync(
      manualPath,
      JSON.stringify({
        manualEvidence: [
          {
            ...passedManualEvidence("desktop-import"),
            evidence: "reports/desktop-import.md"
          },
          {
            ...passedManualEvidence("selected-node-codegen"),
            evidence: "reports/selected-node-codegen.md"
          },
          {
            ...passedManualEvidence("clientstorage-reopen"),
            evidence: "reports/clientstorage-reopen.md"
          },
          {
            ...passedManualEvidence("workflow-chrome-desktop-zero-state"),
            evidence: "reports/workflow-chrome-desktop-zero-state.md"
          }
        ]
      })
    );

    try {
      const output = runNodeScript("scripts/write-release-evidence.mjs", [
        "--record-results",
        resultsPath,
        "--manual-results",
        manualPath,
        "--artifact-root",
        cwd,
        "--evidence-root",
        evidenceRoot,
        "--require-artifacts",
        "--assert-claim",
        "local-development-demo",
        "--json"
      ]);
      const result = JSON.parse(output) as {
        readonly claimEvaluation: {
          readonly blockers: readonly string[];
          readonly ready: boolean;
        };
      };

      expect(result.claimEvaluation).toMatchObject({
        blockers: [],
        ready: true
      });
    } finally {
      rmSync(cwd, { force: true, recursive: true });
    }
  });

  it("lets direct claim evaluation honor documented passing status aliases", async () => {
    const { evaluateReleaseEvidenceClaim } = (await import(
      "../../scripts/write-release-evidence.mjs"
    )) as {
      readonly evaluateReleaseEvidenceClaim: (
        evidence: unknown,
        options: { readonly claim: "local-development-demo" }
      ) => {
        readonly blockers: readonly string[];
        readonly ready: boolean;
      };
    };

    const result = evaluateReleaseEvidenceClaim(
      {
        artifactProvenance: [
          validArtifactProvenance("dist/manifest.json"),
          validArtifactProvenance("dist/plugin.js"),
          validArtifactProvenance("dist/ui.html")
        ],
        commands: [
          { ...directPassedCommand("build"), status: "passed" },
          { ...directPassedCommand("figma:preflight"), status: "success" },
          directPassedCommand("test:runtime")
        ],
        manualEvidence: [
          { ...directPassedManualEvidence("desktop-import"), status: "passed" },
          { ...directPassedManualEvidence("selected-node-codegen"), status: "success" },
          directPassedManualEvidence("clientstorage-reopen"),
          directPassedManualEvidence("workflow-chrome-desktop-zero-state")
        ]
      },
      { claim: "local-development-demo" }
    );

    expect(result).toMatchObject({
      blockers: [],
      ready: true
    });
  });

  it("blocks direct claim evidence with invalid extra passed command and manual rows", async () => {
    const { evaluateReleaseEvidenceClaim } = (await import(
      "../../scripts/write-release-evidence.mjs"
    )) as {
      readonly evaluateReleaseEvidenceClaim: (
        evidence: unknown,
        options: { readonly claim: "local-development-demo" }
      ) => {
        readonly blockers: readonly string[];
        readonly ready: boolean;
      };
    };

    const result = evaluateReleaseEvidenceClaim(
      {
        artifactProvenance: [
          validArtifactProvenance("dist/manifest.json"),
          validArtifactProvenance("dist/plugin.js"),
          validArtifactProvenance("dist/ui.html")
        ],
        commands: [
          directPassedCommand("build"),
          directPassedCommand("figma:preflight"),
          directPassedCommand("test:runtime"),
          { ...directPassedCommand("test:backend"), timestamp: "pending" }
        ],
        manualEvidence: [
          directPassedManualEvidence("desktop-import"),
          directPassedManualEvidence("selected-node-codegen"),
          directPassedManualEvidence("clientstorage-reopen"),
          {
            ...directPassedManualEvidence("web-published-import"),
            evidence: "https://reviewer:secret@example.com/review"
          }
        ]
      },
      { claim: "local-development-demo" }
    );

    expect(result.ready).toBe(false);
    expect(result.blockers).toEqual(
      expect.arrayContaining([
        "Command test:backend has no timestamp.",
        "Manual evidence web-published-import references untrusted artifact URL https://reviewer:secret@example.com/review."
      ])
    );
  });

  it("blocks direct claim evidence with numeric manual evidence statuses", async () => {
    const { evaluateReleaseEvidenceClaim } = (await import(
      "../../scripts/write-release-evidence.mjs"
    )) as {
      readonly evaluateReleaseEvidenceClaim: (
        evidence: unknown,
        options: { readonly claim: "local-development-demo" }
      ) => {
        readonly blockers: readonly string[];
        readonly ready: boolean;
      };
    };

    const result = evaluateReleaseEvidenceClaim(
      {
        artifactProvenance: [
          validArtifactProvenance("dist/manifest.json"),
          validArtifactProvenance("dist/plugin.js"),
          validArtifactProvenance("dist/ui.html")
        ],
        commands: [
          directPassedCommand("build"),
          directPassedCommand("figma:preflight"),
          directPassedCommand("test:runtime")
        ],
        manualEvidence: [
          { ...directPassedManualEvidence("desktop-import"), status: 0 },
          directPassedManualEvidence("selected-node-codegen"),
          directPassedManualEvidence("clientstorage-reopen")
        ]
      },
      { claim: "local-development-demo" }
    );

    expect(result.ready).toBe(false);
    expect(result.blockers).toContain(
      "Unsupported manual evidence status 0 for desktop-import."
    );
  });

  it("supports every release-readiness claim from the documented claim matrix", async () => {
    const { buildReleaseEvidence, evaluateReleaseEvidenceClaim } = (await import(
      "../../scripts/write-release-evidence.mjs"
    )) as {
      readonly buildReleaseEvidence: () => unknown;
      readonly evaluateReleaseEvidenceClaim: (
        evidence: unknown,
        options: {
          readonly claim:
            | "local-development-demo"
            | "internal-design-system-pilot"
            | "enterprise-provider-pilot"
            | "public-figma-community-release"
            | "backend-enabled-enterprise-release";
        }
      ) => {
        readonly allowedWording: string;
        readonly blockers: readonly string[];
        readonly ready: boolean;
      };
    };
    const evidence = buildReleaseEvidence();

    [
      "local-development-demo",
      "internal-design-system-pilot",
      "enterprise-provider-pilot",
      "public-figma-community-release",
      "backend-enabled-enterprise-release"
    ].forEach((claim) => {
      expect(() =>
        evaluateReleaseEvidenceClaim(evidence, { claim: claim as never })
      ).not.toThrow();
    });

    const pilot = evaluateReleaseEvidenceClaim(evidence, {
      claim: "internal-design-system-pilot"
    });
    expect(pilot).toMatchObject({
      allowedWording: "Pilot candidate only after the target runtime and provider scope are explicitly evidenced.",
      ready: false
    });
    expect(pilot.blockers).toEqual(
      expect.arrayContaining([
        "Manual evidence web-published-import is not passed.",
        "Manual evidence known-limitations-review is not passed.",
        "Manual evidence provider-scope-review is not passed.",
        "Manual evidence designer-walkthrough-review is not passed.",
        "Manual evidence setup-diagnostics-review is not passed.",
        "Manual evidence support-safe-troubleshooting-review is not passed.",
        "Manual evidence workflow-chrome-zero-state is not passed."
      ])
    );
  });

  it("keeps public and enterprise release claim blockers aligned to security and provider-scope requirements", async () => {
    const { buildReleaseEvidence, evaluateReleaseEvidenceClaim } = (await import(
      "../../scripts/write-release-evidence.mjs"
    )) as {
      readonly buildReleaseEvidence: () => unknown;
      readonly evaluateReleaseEvidenceClaim: (
        evidence: unknown,
        options: {
          readonly claim:
            | "enterprise-provider-pilot"
            | "public-figma-community-release"
            | "backend-enabled-enterprise-release";
        }
      ) => {
        readonly blockers: readonly string[];
        readonly ready: boolean;
      };
    };
    const evidence = buildReleaseEvidence();
    const publicRelease = evaluateReleaseEvidenceClaim(evidence, {
      claim: "public-figma-community-release"
    });
    const enterpriseProvider = evaluateReleaseEvidenceClaim(evidence, {
      claim: "enterprise-provider-pilot"
    });
    const backendRelease = evaluateReleaseEvidenceClaim(evidence, {
      claim: "backend-enabled-enterprise-release"
    });

    expect(publicRelease.blockers).toEqual(
      expect.arrayContaining([
        "Command security:osv is planned.",
        "Manual evidence known-limitations-review is not passed.",
        "Manual evidence provider-scope-review is not passed.",
        "Manual evidence designer-walkthrough-review is not passed."
      ])
    );
    expect(enterpriseProvider.blockers).toEqual(
      expect.arrayContaining([
        "Manual evidence manifest-domain-review is not passed.",
        "Manual evidence known-limitations-review is not passed.",
        "Manual evidence provider-scope-review is not passed."
      ])
    );
    expect(backendRelease.blockers).toEqual(
      expect.arrayContaining([
        "Manual evidence backend-tenant-security-review is not passed.",
        "Manual evidence backend-ha-sla-review is not passed.",
        "Manual evidence known-limitations-review is not passed."
      ])
    );
  });

  it("blocks forged claim evidence with invalid row-specific manual review notes", async () => {
    const { evaluateReleaseEvidenceClaim } = (await import(
      "../../scripts/write-release-evidence.mjs"
    )) as {
      readonly evaluateReleaseEvidenceClaim: (
        evidence: unknown,
        options: { readonly claim: "public-figma-community-release" }
      ) => {
        readonly blockers: readonly string[];
        readonly ready: boolean;
      };
    };

    const result = evaluateReleaseEvidenceClaim(
      {
        artifactProvenance: [],
        commands: [
          directPassedCommand("typecheck"),
          directPassedCommand("lint"),
          directPassedCommand("test:governance"),
          directPassedCommand("test"),
          directPassedCommand("test:runtime"),
          directPassedCommand("test:e2e"),
          directPassedCommand("dependency:check"),
          directPassedCommand("security:osv"),
          directPassedCommand("build"),
          directPassedCommand("figma:preflight")
        ],
        manualEvidence: [
          directPassedManualEvidence("web-published-import"),
          directPassedManualEvidence("dev-mode-codegen"),
          directPassedManualEvidence("plugin-data-relaunch"),
          directPassedManualEvidence("workflow-chrome-zero-state"),
          directPassedManualEvidence("known-limitations-review", validKnownLimitationsNotes()),
          directPassedManualEvidence(
            "provider-scope-review",
            "Reviewer: fixture; cataloged providers, release-supported providers, excluded providers, live evidence mode, and allowed wording reviewed."
          ),
          directPassedManualEvidence(
            "designer-walkthrough-review",
            "Reviewer: fixture; Environment: fixture; Scope: walkthrough; Deferrals: none."
          )
        ]
      },
      { claim: "public-figma-community-release" }
    );

    expect(result.ready).toBe(false);
    expect(result.blockers).toContain(
      "Manual evidence designer-walkthrough-review review notes missing activation milestone."
    );
  });

  it("blocks known limitations evidence that omits required evidence categories", async () => {
    const { evaluateReleaseEvidenceClaim } = (await import(
      "../../scripts/write-release-evidence.mjs"
    )) as {
      readonly evaluateReleaseEvidenceClaim: (
        evidence: unknown,
        options: { readonly claim: "public-figma-community-release" }
      ) => {
        readonly blockers: readonly string[];
        readonly ready: boolean;
      };
    };

    const result = evaluateReleaseEvidenceClaim(
      {
        artifactProvenance: [],
        commands: [
          directPassedCommand("typecheck"),
          directPassedCommand("lint"),
          directPassedCommand("test:governance"),
          directPassedCommand("test"),
          directPassedCommand("test:runtime"),
          directPassedCommand("test:e2e"),
          directPassedCommand("dependency:check"),
          directPassedCommand("security:osv"),
          directPassedCommand("build"),
          directPassedCommand("figma:preflight")
        ],
        manualEvidence: [
          directPassedManualEvidence("web-published-import"),
          directPassedManualEvidence("dev-mode-codegen"),
          directPassedManualEvidence("plugin-data-relaunch"),
          directPassedManualEvidence("workflow-chrome-zero-state"),
          directPassedManualEvidence(
            "known-limitations-review",
            "Reviewer: fixture; release notes, pilot instructions, support guidance, claim wording, and current limitations reviewed."
          ),
          directPassedManualEvidence(
            "provider-scope-review",
            "Reviewer: fixture; cataloged providers, release-supported providers, excluded providers, live evidence mode, and allowed wording reviewed."
          ),
          directPassedManualEvidence("designer-walkthrough-review", validDesignerWalkthroughNotes())
        ]
      },
      { claim: "public-figma-community-release" }
    );

    expect(result.ready).toBe(false);
    expect(result.blockers).toEqual(
      expect.arrayContaining([
        "Manual evidence known-limitations-review review notes missing runtime evidence.",
        "Manual evidence known-limitations-review review notes missing provider scope.",
        "Manual evidence known-limitations-review review notes missing backend boundary status.",
        "Manual evidence known-limitations-review review notes missing security notes.",
        "Manual evidence known-limitations-review review notes missing deferred testing docs."
      ])
    );
  });

  it("blocks designer walkthrough evidence that omits value-signal understanding", async () => {
    const { evaluateReleaseEvidenceClaim } = (await import(
      "../../scripts/write-release-evidence.mjs"
    )) as {
      readonly evaluateReleaseEvidenceClaim: (
        evidence: unknown,
        options: { readonly claim: "public-figma-community-release" }
      ) => {
        readonly blockers: readonly string[];
        readonly ready: boolean;
      };
    };

    const result = evaluateReleaseEvidenceClaim(
      {
        artifactProvenance: [],
        commands: [
          directPassedCommand("typecheck"),
          directPassedCommand("lint"),
          directPassedCommand("test:governance"),
          directPassedCommand("test"),
          directPassedCommand("test:runtime"),
          directPassedCommand("test:e2e"),
          directPassedCommand("dependency:check"),
          directPassedCommand("security:osv"),
          directPassedCommand("build"),
          directPassedCommand("figma:preflight")
        ],
        manualEvidence: [
          directPassedManualEvidence("web-published-import"),
          directPassedManualEvidence("dev-mode-codegen"),
          directPassedManualEvidence("plugin-data-relaunch"),
          directPassedManualEvidence("workflow-chrome-zero-state"),
          directPassedManualEvidence("known-limitations-review", validKnownLimitationsNotes()),
          directPassedManualEvidence(
            "provider-scope-review",
            "Reviewer: fixture; cataloged providers, release-supported providers, excluded providers, live evidence mode, and allowed wording reviewed."
          ),
          directPassedManualEvidence(
            "designer-walkthrough-review",
            "Reviewer: fixture; activation milestone: Connect provider through Verify build or record QA decision; observed activation path status: Current/Available/Later captured; expected action: recorded; actual action: recorded; critical confusion: none."
          )
        ]
      },
      { claim: "public-figma-community-release" }
    );

    expect(result.ready).toBe(false);
    expect(result.blockers).toContain(
      "Manual evidence designer-walkthrough-review review notes missing value signal understood."
    );
  });

  it("blocks designer walkthrough evidence that omits the four orientation questions", async () => {
    const { evaluateReleaseEvidenceClaim } = (await import(
      "../../scripts/write-release-evidence.mjs"
    )) as {
      readonly evaluateReleaseEvidenceClaim: (
        evidence: unknown,
        options: { readonly claim: "public-figma-community-release" }
      ) => {
        readonly blockers: readonly string[];
        readonly ready: boolean;
      };
    };

    const result = evaluateReleaseEvidenceClaim(
      {
        artifactProvenance: [],
        commands: [
          directPassedCommand("typecheck"),
          directPassedCommand("lint"),
          directPassedCommand("test:governance"),
          directPassedCommand("test"),
          directPassedCommand("test:runtime"),
          directPassedCommand("test:e2e"),
          directPassedCommand("dependency:check"),
          directPassedCommand("security:osv"),
          directPassedCommand("build"),
          directPassedCommand("figma:preflight")
        ],
        manualEvidence: [
          directPassedManualEvidence("web-published-import"),
          directPassedManualEvidence("dev-mode-codegen"),
          directPassedManualEvidence("plugin-data-relaunch"),
          directPassedManualEvidence("workflow-chrome-zero-state"),
          directPassedManualEvidence("known-limitations-review", validKnownLimitationsNotes()),
          directPassedManualEvidence(
            "provider-scope-review",
            "Reviewer: fixture; cataloged providers, release-supported providers, excluded providers, live evidence mode, and allowed wording reviewed."
          ),
          directPassedManualEvidence(
            "designer-walkthrough-review",
            "Reviewer: fixture; activation milestone: Connect provider through Verify build or record QA decision; observed activation path status: Current/Available/Later captured; value signal understood: recorded; expected action: recorded; actual action: recorded; task completion: pass; critical confusion: none."
          )
        ]
      },
      { claim: "public-figma-community-release" }
    );

    expect(result.ready).toBe(false);
    expect(result.blockers).toEqual(
      expect.arrayContaining([
        "Manual evidence designer-walkthrough-review review notes missing where am I.",
        "Manual evidence designer-walkthrough-review review notes missing how did I get here.",
        "Manual evidence designer-walkthrough-review review notes missing what do I click next.",
        "Manual evidence designer-walkthrough-review review notes missing what does this do."
      ])
    );
  });

  it("blocks forged claim evidence without package artifact provenance rows", async () => {
    const { evaluateReleaseEvidenceClaim } = (await import(
      "../../scripts/write-release-evidence.mjs"
    )) as {
      readonly evaluateReleaseEvidenceClaim: (
        evidence: unknown,
        options: { readonly claim: "public-figma-community-release" }
      ) => {
        readonly blockers: readonly string[];
        readonly ready: boolean;
      };
    };

    const result = evaluateReleaseEvidenceClaim(
      {
        artifactProvenance: [],
        commands: [
          directPassedCommand("typecheck"),
          directPassedCommand("lint"),
          directPassedCommand("test:governance"),
          directPassedCommand("test"),
          directPassedCommand("test:runtime"),
          directPassedCommand("test:e2e"),
          directPassedCommand("dependency:check"),
          directPassedCommand("security:osv"),
          directPassedCommand("build"),
          directPassedCommand("figma:preflight")
        ],
        manualEvidence: [
          directPassedManualEvidence("web-published-import"),
          directPassedManualEvidence("dev-mode-codegen"),
          directPassedManualEvidence("plugin-data-relaunch"),
          directPassedManualEvidence("workflow-chrome-zero-state"),
          directPassedManualEvidence("known-limitations-review", validKnownLimitationsNotes()),
          directPassedManualEvidence(
            "provider-scope-review",
            "Reviewer: fixture; cataloged providers, release-supported providers, excluded providers, live evidence mode, and allowed wording reviewed."
          ),
          directPassedManualEvidence(
            "designer-walkthrough-review",
            validDesignerWalkthroughNotes()
          )
        ]
      },
      { claim: "public-figma-community-release" }
    );

    expect(result.ready).toBe(false);
    expect(result.blockers).toEqual(
      expect.arrayContaining([
        "Artifact dist/manifest.json is missing.",
        "Artifact dist/plugin.js is missing.",
        "Artifact dist/ui.html is missing."
      ])
    );
  });

  it("blocks forged claim evidence with incomplete package artifact provenance", async () => {
    const { evaluateReleaseEvidenceClaim } = (await import(
      "../../scripts/write-release-evidence.mjs"
    )) as {
      readonly evaluateReleaseEvidenceClaim: (
        evidence: unknown,
        options: { readonly claim: "public-figma-community-release" }
      ) => {
        readonly blockers: readonly string[];
        readonly ready: boolean;
      };
    };

    const result = evaluateReleaseEvidenceClaim(
      {
        artifactProvenance: [
          { path: "dist/manifest.json", status: "present" },
          { path: "dist/plugin.js", status: "present", sha256: "not-a-hash", sizeBytes: 0 },
          {
            path: "dist/ui.html",
            status: "present",
            sha256: "ee16721e7a9ac3e7b0e431453158eb6d17228a3ae22c5aaf59d042528d824d51",
            sizeBytes: 535062,
            timestamp: "2026-06-09"
          }
        ],
        commands: [
          directPassedCommand("typecheck"),
          directPassedCommand("lint"),
          directPassedCommand("test:governance"),
          directPassedCommand("test"),
          directPassedCommand("test:runtime"),
          directPassedCommand("test:e2e"),
          directPassedCommand("dependency:check"),
          directPassedCommand("security:osv"),
          directPassedCommand("build"),
          directPassedCommand("figma:preflight")
        ],
        manualEvidence: [
          directPassedManualEvidence("web-published-import"),
          directPassedManualEvidence("dev-mode-codegen"),
          directPassedManualEvidence("plugin-data-relaunch"),
          directPassedManualEvidence("workflow-chrome-zero-state"),
          directPassedManualEvidence("known-limitations-review", validKnownLimitationsNotes()),
          directPassedManualEvidence(
            "provider-scope-review",
            "Reviewer: fixture; cataloged providers, release-supported providers, excluded providers, live evidence mode, and allowed wording reviewed."
          ),
          directPassedManualEvidence(
            "designer-walkthrough-review",
            validDesignerWalkthroughNotes()
          )
        ]
      },
      { claim: "public-figma-community-release" }
    );

    expect(result.ready).toBe(false);
    expect(result.blockers).toEqual(
      expect.arrayContaining([
        "Artifact dist/manifest.json has no sha256.",
        "Artifact dist/manifest.json has no size bytes.",
        "Artifact dist/manifest.json has no timestamp.",
        "Artifact dist/plugin.js has invalid sha256.",
        "Artifact dist/plugin.js has invalid size bytes.",
        "Artifact dist/plugin.js has no timestamp.",
        "Artifact dist/ui.html has invalid timestamp 2026-06-09."
      ])
    );
  });

  it("blocks forged direct claim evidence with duplicate evidence rows", async () => {
    const { evaluateReleaseEvidenceClaim } = (await import(
      "../../scripts/write-release-evidence.mjs"
    )) as {
      readonly evaluateReleaseEvidenceClaim: (
        evidence: unknown,
        options: { readonly claim: "public-figma-community-release" }
      ) => {
        readonly blockers: readonly string[];
        readonly ready: boolean;
      };
    };

    const result = evaluateReleaseEvidenceClaim(
      {
        artifactProvenance: [
          validArtifactProvenance("dist/manifest.json"),
          { path: "dist/plugin.js", status: "missing" },
          validArtifactProvenance("dist/plugin.js"),
          validArtifactProvenance("dist/ui.html")
        ],
        commands: [
          { ...directPassedCommand("typecheck"), status: "fail" },
          directPassedCommand("typecheck"),
          directPassedCommand("lint"),
          directPassedCommand("test:governance"),
          directPassedCommand("test"),
          directPassedCommand("test:runtime"),
          directPassedCommand("test:e2e"),
          directPassedCommand("dependency:check"),
          directPassedCommand("security:osv"),
          directPassedCommand("build"),
          directPassedCommand("figma:preflight")
        ],
        manualEvidence: [
          directPassedManualEvidence("web-published-import", "Reviewer: stale duplicate."),
          directPassedManualEvidence("web-published-import"),
          directPassedManualEvidence("dev-mode-codegen"),
          directPassedManualEvidence("plugin-data-relaunch"),
          directPassedManualEvidence("workflow-chrome-zero-state"),
          directPassedManualEvidence("known-limitations-review", validKnownLimitationsNotes()),
          directPassedManualEvidence(
            "provider-scope-review",
            "Reviewer: fixture; cataloged providers, release-supported providers, excluded providers, live evidence mode, and allowed wording reviewed."
          ),
          directPassedManualEvidence(
            "designer-walkthrough-review",
            validDesignerWalkthroughNotes()
          )
        ]
      },
      { claim: "public-figma-community-release" }
    );

    expect(result.ready).toBe(false);
    expect(result.blockers).toEqual(
      expect.arrayContaining([
        "Duplicate release command result typecheck.",
        "Duplicate artifact provenance path dist/plugin.js.",
        "Duplicate manual evidence id web-published-import."
      ])
    );
  });

  it("blocks forged direct claim evidence with unknown rows and unsupported statuses", async () => {
    const { evaluateReleaseEvidenceClaim } = (await import(
      "../../scripts/write-release-evidence.mjs"
    )) as {
      readonly evaluateReleaseEvidenceClaim: (
        evidence: unknown,
        options: { readonly claim: "public-figma-community-release" }
      ) => {
        readonly blockers: readonly string[];
        readonly ready: boolean;
      };
    };

    const result = evaluateReleaseEvidenceClaim(
      {
        artifactProvenance: [
          validArtifactProvenance("dist/manifest.json"),
          validArtifactProvenance("dist/plugin.js"),
          validArtifactProvenance("dist/ui.html"),
          { path: "dist/extra.js", status: "done" }
        ],
        commands: [
          directPassedCommand("typecheck"),
          directPassedCommand("lint"),
          directPassedCommand("test:governance"),
          directPassedCommand("test"),
          directPassedCommand("test:runtime"),
          directPassedCommand("test:e2e"),
          directPassedCommand("dependency:check"),
          directPassedCommand("security:osv"),
          directPassedCommand("build"),
          directPassedCommand("figma:preflight"),
          { script: "test:goverance", status: "done" }
        ],
        manualEvidence: [
          directPassedManualEvidence("web-published-import"),
          directPassedManualEvidence("dev-mode-codegen"),
          directPassedManualEvidence("plugin-data-relaunch"),
          directPassedManualEvidence("workflow-chrome-zero-state"),
          directPassedManualEvidence("known-limitations-review", validKnownLimitationsNotes()),
          directPassedManualEvidence(
            "provider-scope-review",
            "Reviewer: fixture; cataloged providers, release-supported providers, excluded providers, live evidence mode, and allowed wording reviewed."
          ),
          directPassedManualEvidence(
            "designer-walkthrough-review",
            validDesignerWalkthroughNotes()
          ),
          { id: "desktop-import-review", status: "done" }
        ]
      },
      { claim: "public-figma-community-release" }
    );

    expect(result.ready).toBe(false);
    expect(result.blockers).toEqual(
      expect.arrayContaining([
        "Unknown release command result test:goverance.",
        "Unsupported release command status done for test:goverance.",
        "Unknown artifact provenance path dist/extra.js.",
        "Unsupported artifact provenance status done for dist/extra.js.",
        "Unknown manual evidence id desktop-import-review.",
        "Unsupported manual evidence status done for desktop-import-review."
      ])
    );
  });

  it("fails the CLI release-claim assertion when evidence is only planned", () => {
    expect(() =>
      runNodeScript("scripts/write-release-evidence.mjs", [
        "--assert-claim",
        "local-development-demo",
        "--json"
      ])
    ).toThrow(/Release claim local-development-demo is not ready/);
  });

  it("fails strict performance evidence when required report pairs are missing", () => {
    const cwd = makeTempDir();

    try {
      expect(() =>
        runNodeScript(
          "scripts/write-performance-evidence.mjs",
          ["--require-reports", "--json"],
          { cwd }
        )
      ).toThrow(/Missing required performance reports/);
    } finally {
      rmSync(cwd, { force: true, recursive: true });
    }
  });

  it("records performance report hashes, sizes, timestamps, and entry counts", () => {
    const cwd = makeTempDir();
    const performanceDir = join(cwd, "reports", "performance");
    mkdirSync(performanceDir, { recursive: true });
    mkdirSync(join(cwd, "src", "app"), { recursive: true });
    writeFileSync(join(cwd, "src", "app", "WorkflowShell.tsx"), "export const marker = true;\n", "utf8");

    requiredPerformanceReportBasenames.forEach((basename) => {
      writeFileSync(
        join(performanceDir, `${basename}.md`),
        `# ${basename}\n\n| Scenario | p99 ms |\n| --- | ---: |\n| Fixture | 7 |\n`,
        "utf8"
      );
      writeFileSync(
        join(performanceDir, `${basename}.json`),
        JSON.stringify({
          generatedAt: "2026-06-09T12:00:00.000Z",
          entries: [
            {
              name: "Fixture",
              bottleneckScore: basename === "workflow-latest" ? 75 : 0,
              metrics: { p50Ms: 1, p95Ms: 3, p99Ms: 7, maxMs: 8, sampleCount: 20 }
            }
          ]
        }),
        "utf8"
      );
    });

    try {
      const output = runNodeScript(
        "scripts/write-performance-evidence.mjs",
        ["--require-reports", "--json"],
        { cwd }
      );
      const result = JSON.parse(output) as {
        readonly reports: readonly {
          readonly basename: string;
          readonly status: string;
          readonly freshnessStatus: string;
          readonly newestInputPath: string;
          readonly newestInputTimestamp: string;
          readonly entryCount: number;
          readonly highestBottleneckScore: number;
          readonly markdown: {
            readonly sha256: string;
            readonly sizeBytes: number;
            readonly timestamp: string;
          };
          readonly json: {
            readonly sha256: string;
            readonly sizeBytes: number;
            readonly timestamp: string;
          };
        }[];
      };

      expect(result.reports.map((report) => report.basename)).toEqual(
        requiredPerformanceReportBasenames
      );
      result.reports.forEach((report) => {
        expect(report.status).toBe("present");
        expect(report.entryCount).toBe(1);
        expect(report.freshnessStatus).toBe("fresh");
        expect(report.newestInputPath).toBe("src/app/WorkflowShell.tsx");
        expect(report.newestInputTimestamp).toMatch(/^\d{4}-\d{2}-\d{2}T/);
        expect(report.markdown.sha256).toMatch(/^[a-f0-9]{64}$/);
        expect(report.json.sha256).toMatch(/^[a-f0-9]{64}$/);
        expect(report.markdown.sizeBytes).toBeGreaterThan(0);
        expect(report.json.sizeBytes).toBeGreaterThan(0);
        expect(report.markdown.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T/);
        expect(report.json.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T/);
      });
      expect(
        result.reports.find((report) => report.basename === "workflow-latest")
          ?.highestBottleneckScore
      ).toBe(75);
    } finally {
      rmSync(cwd, { force: true, recursive: true });
    }
  });

  it("fails strict performance evidence when required reports are older than source inputs", () => {
    const cwd = makeTempDir();
    const performanceDir = join(cwd, "reports", "performance");
    const sourceDir = join(cwd, "src", "app");
    mkdirSync(performanceDir, { recursive: true });
    mkdirSync(sourceDir, { recursive: true });

    requiredPerformanceReportBasenames.forEach((basename) => {
      writeFileSync(join(performanceDir, `${basename}.md`), `# ${basename}\n`, "utf8");
      writeFileSync(
        join(performanceDir, `${basename}.json`),
        JSON.stringify({ entries: [{ name: "Fixture", metrics: { p50Ms: 1, p95Ms: 2, p99Ms: 3 } }] }),
        "utf8"
      );
    });

    const oldDate = new Date("2026-06-09T12:00:00.000Z");
    const newDate = new Date("2026-06-09T12:05:00.000Z");
    requiredPerformanceReportBasenames.forEach((basename) => {
      utimesSync(join(performanceDir, `${basename}.md`), oldDate, oldDate);
      utimesSync(join(performanceDir, `${basename}.json`), oldDate, oldDate);
    });
    const changedSourcePath = join(sourceDir, "ChangedWorkflow.ts");
    writeFileSync(changedSourcePath, "export const changed = true;\n", "utf8");
    utimesSync(changedSourcePath, newDate, newDate);

    try {
      expect(() =>
        runNodeScript(
          "scripts/write-performance-evidence.mjs",
          ["--require-reports", "--json"],
          { cwd }
        )
      ).toThrow(/Stale required performance reports: workflow-latest \(newest input src\/app\/ChangedWorkflow.ts\)/);
    } finally {
      rmSync(cwd, { force: true, recursive: true });
    }
  });

  it("records configured-but-blocked release gates without treating them as failures", () => {
    const cwd = makeTempDir();
    const resultsPath = join(cwd, "release-results.json");
    writeFileSync(
      resultsPath,
      JSON.stringify({
        commands: [
          {
            script: "test:provider-live:sandbox",
            exitCode: 2,
            timestamp: "2026-06-06T18:03:00.000Z",
            notes: "Sandbox provider live tests require FIGOPS_PROVIDER_SANDBOX_CONFIG."
          }
        ]
      })
    );

    try {
      const output = runNodeScript("scripts/write-release-evidence.mjs", [
        "--record-results",
        resultsPath,
        "--json"
      ]);
      const result = JSON.parse(output) as {
        readonly commands: readonly {
          readonly script: string;
          readonly status: string;
          readonly notes: string;
        }[];
      };

      expect(result.commands).toContainEqual(
        expect.objectContaining({
          script: "test:provider-live:sandbox",
          status: "blocked",
          notes: "Sandbox provider live tests require FIGOPS_PROVIDER_SANDBOX_CONFIG."
        })
      );
    } finally {
      rmSync(cwd, { force: true, recursive: true });
    }
  });

  it("records supplied release command results without executing expensive commands", () => {
    const cwd = makeTempDir();
    const resultsPath = join(cwd, "release-results.json");
    writeFileSync(
      resultsPath,
      JSON.stringify({
        commands: [
          {
            script: "typecheck",
            exitCode: 0,
            timestamp: "2026-06-06T18:01:00.000Z",
            notes: "Fixture typecheck passed."
          },
          {
            script: "lint",
            exitCode: 1,
            timestamp: "2026-06-06T18:02:00.000Z",
            notes: "Fixture lint failed."
          }
        ]
      })
    );

    try {
      const output = runNodeScript("scripts/write-release-evidence.mjs", [
        "--record-results",
        resultsPath,
        "--json"
      ]);
      const result = JSON.parse(output) as {
        readonly mode: string;
        readonly commands: readonly {
          readonly script: string;
          readonly status: string;
          readonly timestamp: string;
          readonly notes: string;
        }[];
      };

      expect(result.mode).toBe("recorded");
      expect(result.commands).toContainEqual(
        expect.objectContaining({
          script: "typecheck",
          status: "pass",
          timestamp: "2026-06-06T18:01:00.000Z",
          notes: "Fixture typecheck passed."
        })
      );
      expect(result.commands).toContainEqual(
        expect.objectContaining({
          script: "lint",
          status: "fail",
          timestamp: "2026-06-06T18:02:00.000Z",
          notes: "Fixture lint failed."
        })
      );
      expect(result.commands.find((command) => command.script === "test")?.status).toBe("planned");
    } finally {
      rmSync(cwd, { force: true, recursive: true });
    }
  });

  it("blocks invalid passed command evidence before rendering a release ledger", () => {
    const cwd = makeTempDir();
    const resultsPath = join(cwd, "release-results.json");
    writeFileSync(
      resultsPath,
      JSON.stringify({
        commands: [
          {
            script: "typecheck",
            status: "pass"
          },
          {
            script: "lint",
            status: "pass",
            timestamp: "2026-06-09"
          }
        ]
      })
    );

    try {
      expect(() =>
        runNodeScript("scripts/write-release-evidence.mjs", [
          "--record-results",
          resultsPath,
          "--json"
        ])
      ).toThrow(/Invalid command evidence: Command typecheck has no timestamp/);
    } finally {
      rmSync(cwd, { force: true, recursive: true });
    }
  });

  it("blocks duplicate recorded command results instead of silently overriding them", () => {
    const cwd = makeTempDir();
    const resultsPath = join(cwd, "release-results.json");
    writeFileSync(
      resultsPath,
      JSON.stringify({
        commands: [
          {
            script: "typecheck",
            status: "pass",
            timestamp: "2026-06-06T18:01:00.000Z"
          },
          {
            script: "typecheck",
            status: "fail",
            timestamp: "2026-06-06T18:02:00.000Z"
          }
        ]
      })
    );

    try {
      expect(() =>
        runNodeScript("scripts/write-release-evidence.mjs", [
          "--record-results",
          resultsPath,
          "--json"
        ])
      ).toThrow(/Duplicate release command result typecheck/);
    } finally {
      rmSync(cwd, { force: true, recursive: true });
    }
  });

  it("blocks duplicate manual evidence rows instead of silently overriding them", () => {
    const cwd = makeTempDir();
    const manualPath = join(cwd, "manual-results.json");
    writeFileSync(
      manualPath,
      JSON.stringify({
        manualEvidence: [
          {
            id: "desktop-import",
            evidence: "docs/manual-figma-runtime-verification.md",
            status: "pass",
            timestamp: "2026-06-09T12:00:00.000Z"
          },
          {
            id: "desktop-import",
            evidence: "docs/figma-runtime-release-evidence.md",
            status: "pending",
            timestamp: "2026-06-09T12:01:00.000Z"
          }
        ]
      })
    );

    try {
      expect(() =>
        runNodeScript("scripts/write-release-evidence.mjs", [
          "--manual-results",
          manualPath,
          "--json"
        ])
      ).toThrow(/Duplicate manual evidence id desktop-import/);
    } finally {
      rmSync(cwd, { force: true, recursive: true });
    }
  });

  it("blocks unknown recorded command results instead of silently ignoring them", () => {
    const cwd = makeTempDir();
    const resultsPath = join(cwd, "release-results.json");
    writeFileSync(
      resultsPath,
      JSON.stringify({
        commands: [
          {
            script: "test:goverance",
            status: "pass",
            timestamp: "2026-06-06T18:01:00.000Z"
          }
        ]
      })
    );

    try {
      expect(() =>
        runNodeScript("scripts/write-release-evidence.mjs", [
          "--record-results",
          resultsPath,
          "--json"
        ])
      ).toThrow(/Unknown release command result test:goverance/);
    } finally {
      rmSync(cwd, { force: true, recursive: true });
    }
  });

  it("blocks unknown manual evidence rows instead of silently ignoring them", () => {
    const cwd = makeTempDir();
    const manualPath = join(cwd, "manual-results.json");
    writeFileSync(
      manualPath,
      JSON.stringify({
        manualEvidence: [
          {
            id: "desktop-import-review",
            evidence: "docs/manual-figma-runtime-verification.md",
            status: "pass",
            timestamp: "2026-06-09T12:00:00.000Z"
          }
        ]
      })
    );

    try {
      expect(() =>
        runNodeScript("scripts/write-release-evidence.mjs", [
          "--manual-results",
          manualPath,
          "--json"
        ])
      ).toThrow(/Unknown manual evidence id desktop-import-review/);
    } finally {
      rmSync(cwd, { force: true, recursive: true });
    }
  });

  it("blocks unsupported command result statuses instead of normalizing typos to failure", () => {
    const cwd = makeTempDir();
    const resultsPath = join(cwd, "release-results.json");
    writeFileSync(
      resultsPath,
      JSON.stringify({
        commands: [
          {
            script: "typecheck",
            status: "pas",
            timestamp: "2026-06-06T18:01:00.000Z"
          }
        ]
      })
    );

    try {
      expect(() =>
        runNodeScript("scripts/write-release-evidence.mjs", [
          "--record-results",
          resultsPath,
          "--json"
        ])
      ).toThrow(/Unsupported release command status pas for typecheck/);
    } finally {
      rmSync(cwd, { force: true, recursive: true });
    }
  });

  it("blocks unsupported manual evidence statuses instead of normalizing typos to failure", () => {
    const cwd = makeTempDir();
    const manualPath = join(cwd, "manual-results.json");
    writeFileSync(
      manualPath,
      JSON.stringify({
        manualEvidence: [
          {
            id: "desktop-import",
            evidence: "docs/manual-figma-runtime-verification.md",
            status: "done",
            timestamp: "2026-06-09T12:00:00.000Z"
          }
        ]
      })
    );

    try {
      expect(() =>
        runNodeScript("scripts/write-release-evidence.mjs", [
          "--manual-results",
          manualPath,
          "--json"
        ])
      ).toThrow(/Unsupported manual evidence status done for desktop-import/);
    } finally {
      rmSync(cwd, { force: true, recursive: true });
    }
  });

  it("blocks numeric manual evidence statuses instead of treating them as command exit codes", () => {
    const cwd = makeTempDir();
    const manualPath = join(cwd, "manual-results.json");
    writeFileSync(
      manualPath,
      JSON.stringify({
        manualEvidence: [
          {
            id: "desktop-import",
            evidence: "docs/manual-figma-runtime-verification.md",
            status: 0,
            timestamp: "2026-06-09T12:00:00.000Z"
          }
        ]
      })
    );

    try {
      expect(() =>
        runNodeScript("scripts/write-release-evidence.mjs", [
          "--manual-results",
          manualPath,
          "--json"
        ])
      ).toThrow(/Unsupported manual evidence status 0 for desktop-import/);
    } finally {
      rmSync(cwd, { force: true, recursive: true });
    }
  });

  it("blocks invalid passed manual evidence before rendering a release ledger", () => {
    const cwd = makeTempDir();
    const manualPath = join(cwd, "manual-results.json");
    writeFileSync(
      manualPath,
      JSON.stringify({
        manualEvidence: [
          {
            id: "desktop-import",
            status: "pass",
            timestamp: "2026-06-09T12:00:00.000Z"
          },
          {
            id: "selected-node-codegen",
            evidence: "docs/manual-figma-runtime-verification.md",
            status: "pass",
            timestamp: "2026-06-09"
          },
          {
            id: "clientstorage-reopen",
            evidence: "javascript:alert(1)",
            status: "pass",
            timestamp: "2026-06-09T12:00:00.000Z"
          }
        ]
      })
    );

    try {
      expect(() =>
        runNodeScript("scripts/write-release-evidence.mjs", [
          "--manual-results",
          manualPath,
          "--json"
        ])
      ).toThrow(/Manual evidence desktop-import has no evidence artifact/);
    } finally {
      rmSync(cwd, { force: true, recursive: true });
    }
  });

  it("blocks passed manual evidence without reviewer notes before rendering a release ledger", () => {
    const cwd = makeTempDir();
    const manualPath = join(cwd, "manual-results.json");
    writeFileSync(
      manualPath,
      JSON.stringify({
        manualEvidence: [
          {
            id: "desktop-import",
            evidence: "docs/manual-figma-runtime-verification.md",
            status: "pass",
            timestamp: "2026-06-09T12:00:00.000Z"
          }
        ]
      })
    );

    try {
      expect(() =>
        runNodeScript("scripts/write-release-evidence.mjs", [
          "--manual-results",
          manualPath,
          "--json"
        ])
      ).toThrow(/Manual evidence desktop-import has no review notes/);
    } finally {
      rmSync(cwd, { force: true, recursive: true });
    }
  });

  it("blocks passed designer walkthrough evidence with generic reviewer notes", () => {
    const cwd = makeTempDir();
    const manualPath = join(cwd, "manual-results.json");
    writeFileSync(
      manualPath,
      JSON.stringify({
        manualEvidence: [
          {
            id: "designer-walkthrough-review",
            evidence: "docs/workflows/workflow-audit-report.md",
            notes: "Reviewer: fixture; Environment: fixture; Scope: walkthrough; Deferrals: none.",
            status: "pass",
            timestamp: "2026-06-09T12:00:00.000Z"
          }
        ]
      })
    );

    try {
      expect(() =>
        runNodeScript("scripts/write-release-evidence.mjs", [
          "--manual-results",
          manualPath,
          "--json"
        ])
      ).toThrow(
        /Manual evidence designer-walkthrough-review review notes missing activation milestone/
      );
    } finally {
      rmSync(cwd, { force: true, recursive: true });
    }
  });

  it("blocks generic notes for scoped provider backend and support manual reviews", () => {
    const cases = [
      {
        id: "provider-sandbox-review",
        expected: /Manual evidence provider-sandbox-review review notes missing host type/
      },
      {
        id: "known-limitations-review",
        expected: /Manual evidence known-limitations-review review notes missing release notes/
      },
      {
        id: "provider-scope-review",
        expected: /Manual evidence provider-scope-review review notes missing cataloged providers/
      },
      {
        id: "setup-diagnostics-review",
        expected: /Manual evidence setup-diagnostics-review review notes missing wrong token scope/
      },
      {
        id: "support-safe-troubleshooting-review",
        expected:
          /Manual evidence support-safe-troubleshooting-review review notes missing troubleshooting output/
      },
      {
        id: "manifest-domain-review",
        expected: /Manual evidence manifest-domain-review review notes missing Figma manifest strategy/
      },
      {
        id: "deployed-backend-smoke",
        expected: /Manual evidence deployed-backend-smoke review notes missing deployed Worker\/API endpoint/
      },
      {
        id: "backend-tenant-security-review",
        expected:
          /Manual evidence backend-tenant-security-review review notes missing tenant isolation/
      },
      {
        id: "backend-ha-sla-review",
        expected: /Manual evidence backend-ha-sla-review review notes missing deployment topology/
      }
    ] as const;

    cases.forEach(({ expected, id }) => {
      const cwd = makeTempDir();
      const manualPath = join(cwd, "manual-results.json");
      writeFileSync(
        manualPath,
        JSON.stringify({
          manualEvidence: [
            {
              id,
              evidence: "docs/release-evidence-ledger.md",
              notes: `Reviewer: fixture; Environment: fixture; Scope: ${id}; Deferrals: none.`,
              status: "pass",
              timestamp: "2026-06-09T12:00:00.000Z"
            }
          ]
        })
      );

      try {
        expect(() =>
          runNodeScript("scripts/write-release-evidence.mjs", [
            "--manual-results",
            manualPath,
            "--json"
          ])
        ).toThrow(expected);
      } finally {
        rmSync(cwd, { force: true, recursive: true });
      }
    });
  });

  it("collects explicit execution evidence through an injectable command runner", async () => {
    const { collectCommandResults } = (await import("../../scripts/write-release-evidence.mjs")) as {
      readonly collectCommandResults: (options: {
        readonly commands: readonly { readonly script: string; readonly command: string }[];
        readonly commandRunner: (command: { readonly script: string }) => {
          readonly exitCode?: number;
          readonly notes?: string;
        };
        readonly now: () => Date;
      }) => readonly {
        readonly script: string;
        readonly status: string;
        readonly timestamp: string;
        readonly startedAt: string;
        readonly completedAt: string;
        readonly exitCode: number;
        readonly notes: string;
      }[];
    };
    const timestamps = [
      "2026-06-06T18:10:00.000Z",
      "2026-06-06T18:10:01.000Z",
      "2026-06-06T18:10:02.000Z",
      "2026-06-06T18:10:03.000Z"
    ].map((timestamp) => new Date(timestamp));
    let timestampIndex = 0;

    const results = collectCommandResults({
      commands: [
        { script: "fixture:pass", command: "fixture pass" },
        { script: "fixture:fail", command: "fixture fail" }
      ],
      commandRunner: (command) => {
        if (command.script === "fixture:fail") {
          throw Object.assign(new Error("Fixture failure."), { status: 2 });
        }

        return { exitCode: 0, notes: "Fixture runner passed." };
      },
      now: () => timestamps[timestampIndex++] ?? timestamps.at(-1) ?? new Date(0)
    });

    expect(results).toEqual([
      expect.objectContaining({
        script: "fixture:pass",
        status: "pass",
        timestamp: "2026-06-06T18:10:01.000Z",
        startedAt: "2026-06-06T18:10:00.000Z",
        completedAt: "2026-06-06T18:10:01.000Z",
        exitCode: 0,
        notes: "Fixture runner passed."
      }),
      expect.objectContaining({
        script: "fixture:fail",
        status: "fail",
        timestamp: "2026-06-06T18:10:03.000Z",
        startedAt: "2026-06-06T18:10:02.000Z",
        completedAt: "2026-06-06T18:10:03.000Z",
        exitCode: 2,
        notes: "Fixture failure."
      })
    ]);
  });

  it("selects only requested release evidence commands for scoped execution", async () => {
    const { selectReleaseCommands } = (await import("../../scripts/write-release-evidence.mjs")) as {
      readonly selectReleaseCommands: (
        commands: readonly { readonly script: string; readonly command: string }[],
        scripts: string
      ) => readonly { readonly script: string; readonly command: string }[];
    };

    const selected = selectReleaseCommands(
      [
        { command: "pnpm typecheck", script: "typecheck" },
        { command: "pnpm test:runtime", script: "test:runtime" },
        { command: "pnpm build", script: "build" },
        { command: "pnpm figma:preflight", script: "figma:preflight" }
      ],
      " test:runtime, build ,figma:preflight "
    );

    expect(selected.map((command) => command.script)).toEqual([
      "test:runtime",
      "build",
      "figma:preflight"
    ]);
  });

  it("declares the scoped release command selector in the script type facade", () => {
    const declaration = readFileSync(
      join(repositoryRoot, "scripts", "write-release-evidence.d.mts"),
      "utf8"
    );

    expect(declaration).toContain("selectReleaseCommands");
  });

  it("rejects unknown release evidence command selectors", async () => {
    const { selectReleaseCommands } = (await import("../../scripts/write-release-evidence.mjs")) as {
      readonly selectReleaseCommands: (
        commands: readonly { readonly script: string; readonly command: string }[],
        scripts: string
      ) => readonly { readonly script: string; readonly command: string }[];
    };

    expect(() =>
      selectReleaseCommands(
        [
          { command: "pnpm test:runtime", script: "test:runtime" },
          { command: "pnpm build", script: "build" }
        ],
        "test:runtime,missing:lane"
      )
    ).toThrow(/Unknown release evidence command selector: missing:lane/);
  });

  it("collects blocked JSON command evidence without marking the gate as passed", async () => {
    const { collectCommandResults } = (await import("../../scripts/write-release-evidence.mjs")) as {
      readonly collectCommandResults: (options: {
        readonly commands: readonly { readonly script: string; readonly command: string }[];
        readonly commandRunner: () => {
          readonly exitCode?: number;
          readonly stdout?: string;
        };
        readonly now: () => Date;
      }) => readonly {
        readonly script: string;
        readonly status: string;
        readonly notes: string;
      }[];
    };

    const results = collectCommandResults({
      commands: [
        {
          command: "node scripts/run-provider-live-tests.mjs sandbox --json",
          script: "test:provider-live:sandbox"
        }
      ],
      commandRunner: () => ({
        exitCode: 0,
        stdout: JSON.stringify({
          releaseEvidenceStatus: "deferred",
          status: "blocked"
        })
      }),
      now: () => new Date("2026-06-06T18:20:00.000Z")
    });

    expect(results).toEqual([
      expect.objectContaining({
        notes: "Command reported blocked.",
        script: "test:provider-live:sandbox",
        status: "blocked"
      })
    ]);
  });
});

const repositoryRoot = process.cwd();

const runNodeScript = (
  scriptPath: string,
  args: readonly string[],
  options: { readonly cwd?: string } = {}
): string =>
  execFileSync("node", [resolve(repositoryRoot, scriptPath), ...args], {
    cwd: options.cwd ?? repositoryRoot,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"]
  });

const makeTempDir = (): string => mkdtempSync(join(tmpdir(), "figops-release-evidence-"));

const writePackageArtifacts = (cwd: string): void => {
  const dist = join(cwd, "dist");
  mkdirSync(dist, { recursive: true });
  writeFileSync(join(dist, "manifest.json"), "{\"name\":\"FigOps\"}", "utf8");
  writeFileSync(join(dist, "plugin.js"), "figma.showUI(__html__);", "utf8");
  writeFileSync(join(dist, "ui.html"), "<main id=\"root\"></main>", "utf8");
  const packageTime = new Date("2026-06-09T12:00:00.000Z");
  ["manifest.json", "plugin.js", "ui.html"].forEach((artifactName) => {
    utimesSync(join(dist, artifactName), packageTime, packageTime);
  });
};

const passedCommand = (script: string) => ({
  script,
  exitCode: 0,
  timestamp: "2026-06-09T12:00:00.000Z"
});

const directPassedCommand = (script: string) => ({
  script,
  status: "pass",
  timestamp: "2026-06-09T12:00:00.000Z"
});

const passedManualEvidence = (id: string) => ({
  id,
  evidence: `docs/manual-figma-runtime-verification.md#${id}`,
  status: "pass",
  timestamp: "2026-06-09T12:00:00.000Z",
  notes: passedManualEvidenceNotes(id)
});

const passedManualEvidenceAt = (id: string, timestamp: string) => ({
  ...passedManualEvidence(id),
  timestamp
});

const passedManualEvidenceNotes = (id: string): string =>
  id === "designer-walkthrough-review"
    ? validDesignerWalkthroughNotes(`Scope: ${id};`)
    : `Reviewer: fixture; Environment: fixture; Scope: ${id}; Deferrals: none.`;

const validDesignerWalkthroughNotes = (scope = "Scope: walkthrough;"): string =>
  `Reviewer: fixture; Environment: fixture; ${scope} activation milestone: Connect provider through Verify build or record QA decision; observed activation path status: Current/Available/Later captured; value signal understood: recorded; expected action: recorded; actual action: recorded; task completion: pass; critical confusion: none; where am I: answered; how did I get here: answered; what do I click next: answered; what does this do: answered; Deferrals: none.`;

const directPassedManualEvidence = (id: string, notes = "Reviewer: fixture; Scope: direct evidence.") => ({
  id,
  evidence: "docs/release-evidence-ledger.md",
  notes,
  status: "pass",
  timestamp: "2026-06-09T12:00:00.000Z"
});

const validKnownLimitationsNotes = (): string =>
  "Reviewer: fixture; release notes, pilot instructions, support guidance, claim wording, and current limitations reviewed; runtime evidence, provider scope, backend boundary status, security notes, and deferred testing docs carried forward.";

const validArtifactProvenance = (path: string) => ({
  path,
  status: "present",
  sha256: "ee16721e7a9ac3e7b0e431453158eb6d17228a3ae22c5aaf59d042528d824d51",
  sizeBytes: validArtifactSizeBytes(path),
  timestamp: "2026-06-09T12:00:00.000Z"
});

const validArtifactSizeBytes = (path: string): number => {
  if (path === "dist/manifest.json") {
    return 2_015;
  }

  if (path === "dist/plugin.js") {
    return 693_147;
  }

  return 544_309;
};

const requiredPerformanceReportBasenames = [
  "workflow-latest",
  "e2e-workflow-latest",
  "hot-path-latest",
  "domain-core-latest",
  "infrastructure-provider-latest",
  "ui-latest",
  "backend",
  "backend-indexed-session-lookup",
  "backend-observed-error",
  "system-load-burst",
  "system-spike-oversized-payloads",
  "system-recovery-job-polling"
] as const;
