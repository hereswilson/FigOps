import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { providerApiSampleProfiles } from "@core/platform/ProviderApiSamples";
import { releaseProviderScopeRows } from "@core/platform/ProviderReleaseScope";
import { platformProviderCatalog } from "@core/platform/TrackerProviderKind";

const workspaceRoot = process.cwd();
const docPath = "docs/release-provider-scope.md";

describe("release provider scope", () => {
  it("keeps cataloged providers separated from release-supported provider claims", () => {
    expect(existsSync(join(workspaceRoot, ...docPath.split("/")))).toBe(true);

    const doc = readWorkspaceFile(docPath);

    [
      "Release Provider Scope",
      "Cataloged does not mean release-supported",
      "docs/provider-live-testing.md",
      "docs/provider-adapter-rollout.md",
      "docs/release-readiness-claim-matrix.md",
      "credentialed provider sandbox",
      "customer-owned demo",
      "public canary does not prove tenant permissions, writes, or enterprise hosts"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("covers every catalog entry with its live evidence mode and release wording", () => {
    const rows = parseMarkdownTable(readWorkspaceFile(docPath));
    const rowsByProvider = new Map(rows.map((row) => [row["Provider kind"], row]));

    releaseProviderScopeRows.forEach((scopeRow) => {
      const metadata = platformProviderCatalog[scopeRow.providerKind];
      const row = rowsByProvider.get(scopeRow.providerKind);
      expect(row, `${scopeRow.providerKind} needs a release-scope row`).toBeDefined();

      expect(row?.Label).toBe(metadata.label);
      expect(row?.Roles).toContain(metadata.roles.join(", "));
      expect(row?.["Implemented depth"]).toBe(metadata.implementedDepth);
      expect(row?.["Live evidence mode"]).toBe(providerApiSampleProfiles[metadata.kind].liveTestMode);
      expect(row?.["Release scope"]).toBe(scopeRow.releaseScope);
      expect(row?.["Allowed wording"]).toBe(scopeRow.allowedWording);
      expect(row?.["Missing evidence"]).toBe(scopeRow.missingEvidence);
    });
  });

  it("does not allow external provider rows to imply tenant writes or enterprise support without sandbox evidence", () => {
    const rows = parseMarkdownTable(readWorkspaceFile(docPath));
    const nonProviderRow = rows.find((row) => row["Provider kind"] === "none");
    const externalProviderRows = rows.filter((row) => row["Provider kind"] !== "none");
    const publicReadRows = externalProviderRows.filter(
      (row) => row["Live evidence mode"] === "public-read"
    );

    expect(nonProviderRow?.["Release scope"]).toBe("not-an-external-provider");

    externalProviderRows.forEach((row) => {
      expect(row["Allowed wording"]).toMatch(/fixture-tested|public read canary|adapter evidence/i);
      expect(row["Allowed wording"]).not.toMatch(/release-supported|production-ready|enterprise-supported/i);
      expect(row["Missing evidence"]).toMatch(
        /credentialed provider sandbox|customer-owned demo|manifest-domain evidence/i
      );
    });

    publicReadRows.forEach((row) => {
      expect(row["Allowed wording"]).toContain(
        "public canary does not prove tenant permissions, writes, or enterprise hosts"
      );
    });
  });
});

const readWorkspaceFile = (path: string): string =>
  readFileSync(join(workspaceRoot, ...path.split("/")), "utf8");

const parseMarkdownTable = (markdown: string): Array<Record<string, string>> => {
  const lines = markdown
    .split(/\r?\n/)
    .filter((line) => line.startsWith("|") && line.endsWith("|"));
  const [headerLine, separatorLine, ...rowLines] = lines;

  expect(headerLine, "release provider scope table header").toBeDefined();
  expect(separatorLine, "release provider scope table separator").toBeDefined();

  const headers = splitTableRow(headerLine);
  return rowLines
    .filter((line) => !/^\|[\s:-]+\|/.test(line))
    .map((line) => {
      const cells = splitTableRow(line);
      return Object.fromEntries(headers.map((header, index) => [header, cells[index] ?? ""]));
    });
};

const splitTableRow = (line: string): string[] =>
  line
    .slice(1, -1)
    .split("|")
    .map((cell) => cell.trim());
