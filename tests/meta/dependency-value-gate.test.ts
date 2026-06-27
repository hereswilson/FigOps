import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const workspaceRoot = process.cwd();
const ledgerPath = "docs/dependency-value-gate.md";

const requiredLedgerColumns = [
  "Package/tool",
  "Root evidence",
  "Value Gate answer",
  "Owning lane",
  "Allowed use",
  "Removal/defer rule",
  "Verification lane"
] as const;

const requiredPackagesAndTools = [
  "@tanstack/react-form",
  "@tanstack/react-pacer",
  "@tanstack/react-query",
  "@tanstack/react-virtual",
  "Effect",
  "Orval",
  "gql.tada",
  "TS-Pattern",
  "typeid-js",
  "Valibot",
  "type-fest",
  "React Doctor",
  "OSV",
  "Socket",
  "Playwright",
  "Vitest",
  "Stryker",
  "dependency-cruiser",
  "Knip",
  "pnpm",
  "Wrangler"
] as const;

describe("dependency value gate ledger", () => {
  it("keeps the BP-006 dependency gate ledger present and source-backed", () => {
    expect(existsSync(join(workspaceRoot, ...ledgerPath.split("/")))).toBe(true);

    const ledger = readWorkspaceFile(ledgerPath);

    expect(ledger).toContain("BP-006 Dependency Value Gate Ledger");
    expect(ledger).toContain("docs/typesafe-tooling.md");
    expect(ledger).toContain("package.json");
    expect(ledger).toContain("Engineering Value Gate");

    requiredLedgerColumns.forEach((column) => {
      expect(ledger, `ledger table should include ${column}`).toContain(column);
    });
  });

  it("requires every major root package/tool entry to state its gate, owner, use, removal rule, and verification lane", () => {
    const ledger = readWorkspaceFile(ledgerPath);
    const tableRows = ledger
      .split(/\r?\n/)
      .filter((line) => line.startsWith("| "))
      .filter((line) => !/^\|\s*-/.test(line));

    requiredPackagesAndTools.forEach((tool) => {
      const matchingRows = tableRows.filter((row) => row.includes(`| ${tool} |`));

      expect(matchingRows.length, `${tool} should have exactly one ledger row`).toBe(1);

      const cells = matchingRows[0]
        .split("|")
        .slice(1, -1)
        .map((cell) => cell.trim());

      expect(cells.length, `${tool} should use the required ledger columns`).toBe(
        requiredLedgerColumns.length
      );
      cells.forEach((cell, index) => {
        expect(cell, `${tool} ${requiredLedgerColumns[index]} should be specific`).not.toBe("");
        expect(cell, `${tool} ${requiredLedgerColumns[index]} needs a concrete decision`).not.toBe(
          "TBD"
        );
      });
      expect(cells[2], `${tool} needs a Value Gate answer`).toMatch(
        /easier to use|reduces real risk|deepens provider implementation|makes future change cheaper|removes ambiguity/
      );
      expect(cells[3], `${tool} needs an owning lane`).toMatch(
        /UI|Provider|Security|Dependency|Runtime|Backend|Architecture|Performance|Test|Contract|Release/
      );
      expect(cells[5], `${tool} needs a removal or defer decision`).toMatch(
        /Remove|Defer|Keep opt-in|Keep dev-only|Do not promote|Replace/
      );
      expect(cells[6], `${tool} needs a runnable verification lane`).toContain("pnpm ");
    });
  });

  it("keeps package.json root dependency evidence aligned with the ledger entries", () => {
    const packageJson = JSON.parse(readWorkspaceFile("package.json")) as {
      readonly dependencies?: Record<string, string>;
      readonly devDependencies?: Record<string, string>;
    };
    const ledger = readWorkspaceFile(ledgerPath);
    const rootDependencies = {
      ...packageJson.dependencies,
      ...packageJson.devDependencies
    };

    [
      "@tanstack/react-form",
      "@tanstack/react-pacer",
      "@tanstack/react-query",
      "@tanstack/react-virtual",
      "effect",
      "gql.tada",
      "ts-pattern",
      "typeid-js",
      "valibot",
      "type-fest",
      "orval",
      "react-doctor",
      "socket",
      "@playwright/test",
      "vitest",
      "@stryker-mutator/core",
      "dependency-cruiser",
      "knip"
    ].forEach((dependencyName) => {
      expect(rootDependencies[dependencyName], `${dependencyName} should stay in package.json`).toBeDefined();
      expect(
        ledger,
        `${dependencyName} should appear in ledger package.json evidence`
      ).toContain(`${dependencyName}@${rootDependencies[dependencyName]}`);
    });
  });
});

const readWorkspaceFile = (path: string): string =>
  readFileSync(join(workspaceRoot, ...path.split("/")), "utf8");
