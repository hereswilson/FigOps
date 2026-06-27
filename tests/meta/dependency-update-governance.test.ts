import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const repositoryRoot = process.cwd();

describe("dependency update governance", () => {
  it("keeps package dependency specs exactly pinned for deterministic update review", () => {
    const packageJson = JSON.parse(readWorkspaceFile("package.json")) as {
      readonly dependencies?: Record<string, string>;
      readonly devDependencies?: Record<string, string>;
      readonly scripts: Record<string, string>;
    };
    const dependencyEntries = Object.entries(packageJson.dependencies ?? {}).concat(
      Object.entries(packageJson.devDependencies ?? {})
    );

    const nonExactSpecs = dependencyEntries.flatMap(([name, specifier]) =>
      isExactVersion(specifier) ? [] : [`${name}@${specifier}`]
    );

    expect(packageJson.scripts["dependency:check"]).toBe("node scripts/check-dependency-updates.mjs --workspace");
    expect(packageJson.scripts["verify:full"]).toContain("dependency:check");
    expect(nonExactSpecs).toEqual([]);
  });

  it("audits current dependencies without network and emits deterministic JSON", () => {
    const output = runDependencyScript(["--json"]);
    const result = JSON.parse(output) as DependencyAuditResult;

    expect(result.mode).toBe("local");
    expect(result.packageName).toBe("figops");
    expect(result.exactPinFindings).toEqual([]);
    expect(result.updateCandidates).toEqual([]);
    expect(result.hasBlockingFindings).toBe(false);
    expect(result.lockfileProvenance).toEqual(
      expect.objectContaining({
        path: "pnpm-lock.yaml",
        status: "synchronized",
        findings: []
      })
    );
    expect(result.lockfileProvenance.sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(result.summary.totalDependencies).toBeGreaterThan(20);
    expect(result.summary.exactPinnedDependencies).toBe(result.summary.totalDependencies);
  });

  it("audits workspace package manifests and keeps internal workspace dependencies explicit", () => {
    const output = runDependencyScript(["--workspace", "--json"]);
    const result = JSON.parse(output) as DependencyAuditResult;

    expect(result.mode).toBe("local");
    expect(result.packageName).toBe("figops");
    expect(result.hasBlockingFindings).toBe(false);
    expect(result.exactPinFindings).toEqual([]);
    expect(result.scriptPinFindings).toEqual([]);
    expect(result.workspacePackages).toEqual([
      expect.objectContaining({
        name: "figops",
        packagePath: "package.json",
        totalDependencies: expect.any(Number)
      }),
      expect.objectContaining({
        name: "@figops/api",
        packagePath: "apps/api/package.json",
        totalDependencies: 1
      }),
      expect.objectContaining({
        name: "@figops/contracts",
        packagePath: "packages/contracts/package.json",
        totalDependencies: 0
      })
    ]);
    expect(result.summary.workspacePackages).toBe(3);
  });

  it("blocks unpinned workspace dependency specs and unpinned pnpm dlx tools", () => {
    const tempDir = mkdtempSync(join(tmpdir(), "figops-workspace-dependency-"));
    writeFileSync(
      join(tempDir, "pnpm-workspace.yaml"),
      ['packages:', '  - "."', '  - "apps/*"', ""].join("\n")
    );
    writeFileSync(
      join(tempDir, "package.json"),
      JSON.stringify({
        name: "fixture-root",
        private: true,
        dependencies: {
          "@fixture/api": "workspace:*"
        }
      })
    );
    mkdirSync(join(tempDir, "apps", "api"), { recursive: true });
    writeFileSync(
      join(tempDir, "apps", "api", "package.json"),
      JSON.stringify({
        name: "@fixture/api",
        private: true,
        scripts: {
          dev: "pnpm dlx wrangler@latest dev"
        },
        dependencies: {
          "@fixture/contracts": "workspace:*",
          hono: "^4.0.0"
        }
      })
    );

    try {
      const result = JSON.parse(
        runDependencyScriptFailure(["--workspace", "--json"], { cwd: tempDir })
      ) as DependencyAuditResult;

      expect(result.hasBlockingFindings).toBe(true);
      expect(result.exactPinFindings).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            name: "hono",
            packagePath: "apps/api/package.json",
            reason: "Dependency specs must be exact versions before update review."
          }),
          expect.objectContaining({
            name: "@fixture/contracts",
            packagePath: "apps/api/package.json",
            reason: "Workspace dependency specs are only allowed for internal workspace packages."
          })
        ])
      );
      expect(result.scriptPinFindings).toContainEqual(
        expect.objectContaining({
          packageName: "wrangler",
          packagePath: "apps/api/package.json",
          reason: "pnpm dlx tools must use exact versions before update review.",
          specifier: "latest"
        })
      );
    } finally {
      rmSync(tempDir, { force: true, recursive: true });
    }
  });

  it("blocks dependency audits when manifest specifiers drift from pnpm-lock importers", () => {
    const tempDir = mkdtempSync(join(tmpdir(), "figops-lockfile-provenance-"));
    writeFileSync(
      join(tempDir, "package.json"),
      JSON.stringify({
        name: "fixture-root",
        private: true,
        dependencies: {
          react: "19.2.7"
        }
      })
    );
    writeFileSync(
      join(tempDir, "pnpm-lock.yaml"),
      [
        "lockfileVersion: '9.0'",
        "",
        "importers:",
        "",
        "  .:",
        "    dependencies:",
        "      react:",
        "        specifier: 19.2.6",
        "        version: 19.2.6",
        ""
      ].join("\n")
    );

    try {
      const result = JSON.parse(runDependencyScriptFailure(["--json"], { cwd: tempDir })) as DependencyAuditResult;

      expect(result.hasBlockingFindings).toBe(true);
      expect(result.lockfileProvenance).toEqual(
        expect.objectContaining({
          path: "pnpm-lock.yaml",
          status: "drifted",
          findings: [
            expect.objectContaining({
              dependency: "react",
              importer: ".",
              manifestSpecifier: "19.2.7",
              lockfileSpecifier: "19.2.6",
              reason: "Manifest dependency specifier does not match pnpm-lock importer specifier."
            })
          ]
        })
      );
    } finally {
      rmSync(tempDir, { force: true, recursive: true });
    }
  });

  it("classifies fixture update candidates by semver risk and required review lane", () => {
    const tempDir = mkdtempSync(join(tmpdir(), "figops-dependency-governance-"));
    const fixturePath = join(tempDir, "outdated.json");
    writeFileSync(
      fixturePath,
      JSON.stringify({
        "@tanstack/react-query": {
          current: "5.101.0",
          dependencyType: "dependencies",
          latest: "6.0.0",
          wanted: "5.102.0"
        },
        effect: {
          current: "3.21.2",
          dependencyType: "dependencies",
          latest: "3.22.0",
          wanted: "3.22.0"
        },
        vite: {
          current: "8.0.16",
          dependencyType: "devDependencies",
          latest: "8.0.17",
          wanted: "8.0.17"
        }
      })
    );

    try {
      const output = runDependencyScript(["--outdated-file", fixturePath, "--json"]);
      const result = JSON.parse(output) as DependencyAuditResult;
      const candidates = Object.fromEntries(
        result.updateCandidates.map((candidate) => [candidate.name, candidate])
      );

      expect(result.mode).toBe("fixture");
      expect(candidates["@tanstack/react-query"]).toEqual(
        expect.objectContaining({
          updateType: "major",
          risk: "breaking-review-required",
          requiredReview: "Breaking-Change Review"
        })
      );
      expect(candidates["@tanstack/react-query"].researchTasks).toContain(
        "Read migration guide and release notes before changing the lockfile."
      );
      expect(candidates["@tanstack/react-query"].recommendedScripts).toEqual(
        expect.arrayContaining(["pnpm test:e2e", "pnpm build"])
      );
      expect(candidates["@tanstack/react-query"].docsReviewTargets).toContain(
        "https://tanstack.com/query/latest/docs/framework/react/overview"
      );

      expect(candidates.effect).toEqual(
        expect.objectContaining({
          updateType: "minor",
          risk: "documented-feature-review",
          requiredReview: "Documented Feature Review"
        })
      );
      expect(candidates.effect.researchTasks).toContain(
        "Identify new documented features and write a red experiment test before adoption."
      );
      expect(candidates.effect.docsReviewTargets).toContain("https://effect.website/docs");

      expect(candidates.vite).toEqual(
        expect.objectContaining({
          updateType: "patch",
          risk: "maintenance-review",
          requiredReview: "Targeted Regression Review"
        })
      );
      expect(candidates.vite.recommendedScripts).toEqual(
        expect.arrayContaining(["pnpm typecheck", "pnpm lint", "pnpm test:governance"])
      );
    } finally {
      rmSync(tempDir, { force: true, recursive: true });
    }
  });

  it("can run live discovery through an injected pnpm-compatible command", () => {
    const tempDir = mkdtempSync(join(tmpdir(), "figops-dependency-live-"));
    const fakePnpmPath = join(tempDir, "fake-pnpm.mjs");
    writeFileSync(
      fakePnpmPath,
      [
        "const args = process.argv.slice(2);",
        "if (args.join(' ') !== 'outdated --format json') {",
        "  throw new Error(`Unexpected args: ${args.join(' ')}`);",
        "}",
        "process.stdout.write(JSON.stringify({",
        "  vitest: { current: '4.1.8', wanted: '4.1.9', latest: '4.1.9', dependencyType: 'devDependencies' }",
        "}));"
      ].join("\n")
    );

    try {
      const output = runDependencyScript([
        "--live",
        "--pnpm-command",
        process.execPath,
        "--pnpm-command-arg",
        fakePnpmPath,
        "--json"
      ]);
      const result = JSON.parse(output) as DependencyAuditResult;

      expect(result.mode).toBe("live");
      expect(result.updateCandidates).toContainEqual(
        expect.objectContaining({
          name: "vitest",
          updateType: "patch",
          risk: "maintenance-review"
        })
      );
    } finally {
      rmSync(tempDir, { force: true, recursive: true });
    }
  });

  it("renders markdown guidance for breaking changes, documented features, and TDD adoption", () => {
    const tempDir = mkdtempSync(join(tmpdir(), "figops-dependency-markdown-"));
    const fixturePath = join(tempDir, "outdated.json");
    writeFileSync(
      fixturePath,
      JSON.stringify({
        react: {
          current: "19.2.7",
          dependencyType: "dependencies",
          latest: "20.0.0",
          wanted: "19.2.8"
        }
      })
    );

    try {
      const output = runDependencyScript(["--outdated-file", fixturePath]);

      expect(output).toContain("# Dependency Update Audit");
      expect(output).toContain("## Breaking-Change Review");
      expect(output).toContain("## Documented Feature Review");
      expect(output).toContain("## TDD Adoption Decision");
      expect(output).toContain("| react | 19.2.7 | 20.0.0 | major |");
      expect(runDependencyScript(["--workspace"])).toContain("## Workspace Packages");
      expect(runDependencyScript(["--workspace"])).toContain("## Script Pin Policy");
    } finally {
      rmSync(tempDir, { force: true, recursive: true });
    }
  });

  it("documents dependency-update governance with source-backed review rules", () => {
    const governanceDoc = readWorkspaceFile("docs/dependency-update-governance.md");
    const evidenceRegistry = readWorkspaceFile("docs/test-evidence-registry.md");

    [
      "Dependency Update Governance",
      "Exact Pin Policy",
      "Breaking-Change Review",
      "Documented Feature Review",
      "TDD Adoption Decision",
      "24-Hour Rule",
      "Deterministic Local Audit",
      "Live Update Discovery",
      "Workspace Manifest Audit",
      "pnpm dlx Tool Pin Policy",
      "Lockfile Provenance",
      "pnpm install --frozen-lockfile"
    ].forEach((term) => {
      expect(governanceDoc).toContain(term);
    });

    expect(evidenceRegistry).toContain("### dependency-updates");
    expect(evidenceRegistry).toContain("https://pnpm.io/supply-chain-security");
    expect(evidenceRegistry).toContain("https://semver.org/");
    expect(evidenceRegistry).toContain("workspace package manifests");
    expect(evidenceRegistry).toContain("pnpm dlx");
    expect(evidenceRegistry).toContain("lockfile provenance");
  });
});

interface DependencyAuditResult {
  readonly mode: "local" | "fixture" | "live";
  readonly packageName: string;
  readonly hasBlockingFindings: boolean;
  readonly exactPinFindings: readonly unknown[];
  readonly scriptPinFindings: readonly unknown[];
  readonly lockfileProvenance: {
    readonly path: string;
    readonly status: "synchronized" | "missing" | "drifted";
    readonly sha256?: string;
    readonly findings: readonly unknown[];
  };
  readonly workspacePackages: readonly {
    readonly name: string;
    readonly packagePath: string;
    readonly totalDependencies: number;
  }[];
  readonly updateCandidates: readonly {
    readonly name: string;
    readonly updateType: "major" | "minor" | "patch" | "current" | "unknown";
    readonly risk: string;
    readonly requiredReview: string;
    readonly recommendedScripts: readonly string[];
    readonly researchTasks: readonly string[];
    readonly docsReviewTargets: readonly string[];
  }[];
  readonly summary: {
    readonly exactPinnedDependencies: number;
    readonly totalDependencies: number;
    readonly workspacePackages: number;
  };
}

const readWorkspaceFile = (path: string): string =>
  readFileSync(join(repositoryRoot, ...path.split("/")), "utf8");

const runDependencyScript = (
  args: readonly string[],
  options: { readonly cwd?: string } = {}
): string =>
  execFileSync("node", [resolve(repositoryRoot, "scripts/check-dependency-updates.mjs"), ...args], {
    cwd: options.cwd ?? repositoryRoot,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"]
  });

const runDependencyScriptFailure = (
  args: readonly string[],
  options: { readonly cwd?: string } = {}
): string => {
  try {
    runDependencyScript(args, options);
  } catch (error) {
    const stdout = (error as { readonly stdout?: Buffer | string }).stdout;
    return Buffer.isBuffer(stdout) ? stdout.toString("utf8") : String(stdout ?? "");
  }

  throw new Error("Expected dependency script to fail.");
};

const isExactVersion = (specifier: string): boolean => /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(specifier);
